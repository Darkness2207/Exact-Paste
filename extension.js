'use strict';
const vscode = require('vscode');
const {normalizeEol, splitUnits, hash, validRecord, matchesRecord, escapeHtml} = require('./core');
const {dict, text} = require('./strings');
const {clearWindows} = require('./clipboard-win');
let ctx, job, status, stopStatus, lang='en', processing=false, preparing=false, clearing=false, canceling=false, storageQueue=Promise.resolve(), storageWarned=false;
const KEY='exactPaste.session.v1', LANG='exactPaste.language', ONBOARD='exactPaste.onboarded';
const t=k=>text(lang,k), cfg=()=>vscode.workspace.getConfiguration('exactPaste');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const msg=(kind,k)=>vscode.window[kind]('Exact Paste: '+t(k));
const info=k=>msg('showInformationMessage',k), warn=k=>msg('showWarningMessage',k);
const confirm=async k=>await vscode.window.showWarningMessage(t(k),{modal:true},t('confirm'))===t('confirm');
function cursorAt(e,offset){return e && e.selections.length===1 && e.selection.isEmpty && e.document.offsetAt(e.selection.active)===offset;}
function target(e,j){return !!e && e.document.uri.toString()===j.uri;}
function persist(record){
  const value=cfg().get('persistSessions',true)?record:undefined;
  storageQueue=storageQueue.catch(()=>{}).then(()=>ctx.workspaceState.update(KEY,value)).catch(()=>{if(!storageWarned){storageWarned=true;warn('storeFail');}});
  return storageQueue;
}
function checkpoint(j){
  if (!j || !j.remaining.length) return undefined;
  return {schema:1,uri:j.uri,offset:j.offset,done:j.done,total:j.total,remaining:j.remaining.slice(),hash:j.expectedHash};
}
function save(j){if(j&&typeof j.expectedText==='string')j.expectedHash=hash(j.expectedText);return persist(checkpoint(j));}
const marked=(label,selected)=>(selected?'$(check) ':'')+label;
const settingNotice=(key,value)=>cfg().get(key)===value?info('settingSaved'):warn('settingMismatch');
function command(name){return 'exactPaste.'+name+'.'+lang;}
function update(){
  const state=preparing?'preparing':job?job.state:'idle';
  void vscode.commands.executeCommand('setContext','exactPaste.state',state);
  if(!status)return;
  if(!job){status.hide();stopStatus.hide();return;}
  const running=state==='running';
  status.name='Exact Paste'; status.text=`$(${running?'debug-pause':'play'}) Exact Paste: ${Math.floor(job.done*100/job.total)}% (${job.done}/${job.total}) · ${t(state)}`;
  status.tooltip=t(preparing?'preparing':running?'pauseTip':'bufferTip');status.command=preparing?undefined:command(running?'pause':'resume');status.show();
  stopStatus.tooltip=t('stopTip');stopStatus.command=command('stop');stopStatus.text='$(debug-stop)';
  if(running)stopStatus.show();else stopStatus.hide();
}
async function chooseLanguage(){
  const choice=await vscode.window.showQuickPick([{label:marked('English',lang==='en'),id:'en'},{label:marked('Tiếng Việt',lang==='vi'),id:'vi'}],{placeHolder:t('chooseLanguage')});
  if(!choice)return false;
  await ctx.globalState.update(LANG,choice.id);lang=ctx.globalState.get(LANG,'en')==='vi'?'vi':'en';await vscode.commands.executeCommand('setContext','exactPaste.language',lang);update();if(lang!==choice.id){warn('settingMismatch');return false;}info('languageSaved');return true;
}
async function chooseMode(set=true){
  const choice=await vscode.window.showQuickPick(['line','word','character'].map(id=>({label:marked(t(id),cfg().get('mode','word')===id),id})),{placeHolder:t('chooseMode')});
  if(choice&&set){await cfg().update('mode',choice.id,vscode.ConfigurationTarget.Global);await settingNotice('mode',choice.id);}
  return choice?.id;
}
async function chooseSpeed(){
  const value=await vscode.window.showInputBox({title:t('speed'),prompt:t('speedPrompt'),value:String(cfg().get('delayMs',20)),validateInput:s=>/^(0|[1-9]\d*)$/.test(s)&&Number(s)<=2000?undefined:t('invalidSpeed')});
  if(value!==undefined){await cfg().update('delayMs',Number(value),vscode.ConfigurationTarget.Global);await settingNotice('delayMs',Number(value));}
}
async function chooseStorage(){
  const pick=await vscode.window.showQuickPick([{label:marked(t('storageOn'),cfg().get('persistSessions',true)===true),id:true,detail:t('storageDiskDetail')},{label:marked(t('storageOff'),cfg().get('persistSessions',true)===false),id:false,detail:t('storageRamDetail')}],{placeHolder:t('persistence')});
  if(!pick)return;await cfg().update('persistSessions',pick.id,vscode.ConfigurationTarget.Global);
  if(cfg().get('persistSessions',true)!==pick.id){warn('settingMismatch');return;}
  if(!pick.id){await persist(undefined);if(ctx.workspaceState.get(KEY)!==undefined){warn('storeFail');return;}}else if(!processing)await save(job);
  info(pick.id?'diskSaved':'ramSaved');
}
function panel(title,html){
  const p=vscode.window.createWebviewPanel('exactPaste.readonly',title,{viewColumn:vscode.ViewColumn.Beside,preserveFocus:true},{enableScripts:false,localResourceRoots:[]});
  p.webview.html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:18px;line-height:1.6} pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--vscode-textCodeBlock-background);padding:14px;font-family:var(--vscode-editor-font-family)} h1,h2{line-height:1.25}</style></head><body>${html}</body></html>`;
}
function guide(){
  const section=(title,keys)=>`<h2>${escapeHtml(t(title))}</h2>${keys.map(k=>`<p>${escapeHtml(t(k))}</p>`).join('')}`;
  panel('Exact Paste — '+t('guide'),`<h1>${escapeHtml(t('welcome'))}</h1>${section('guideBasics',['help1','help2','shortcutHelp'])}${section('guideClipboard',['previewHelp','help3','help4','help6'])}${section('guideRecovery',['help5','newHelp','storageNote'])}<p>${escapeHtml(t('restartNote'))}</p>`);
}
async function readClipboard(){try{const raw=await vscode.env.clipboard.readText();if(!raw){info('empty');return undefined;}return raw;}catch{warn('clipboardReadFail');return undefined;}}
async function preview(){const raw=await readClipboard();if(raw===undefined)return;panel('Exact Paste — '+t('preview'),`<h1>${escapeHtml(t('preview'))}</h1><p>${escapeHtml(t('previewNote'))}</p><p>${t('chars')}: ${raw.length} · ${t('lines')}: ${raw.split(/\r\n|\r|\n/).length}</p>${raw.length>200000?`<p>${escapeHtml(t('truncated'))}</p>`:''}<pre>${escapeHtml(raw.slice(0,200000))}</pre>`);}
async function clear(){
  if(clearing)return;clearing=true;
  try {
    const win=process.platform==='win32';if(!await confirm(win?'confirmClear':'confirmClearOther'))return;
    if(!win){await vscode.env.clipboard.writeText('');info('currentOnly');return;}
    const r=await clearWindows();
    if(!r.current) {try{await vscode.env.clipboard.writeText('');}catch{}}
    if(r.current&&r.history)info('cleared');else warn('partial');
  }finally{clearing=false;}
}
function offerHeld(j){void vscode.window.showInformationMessage('Exact Paste: '+t('retained'),t('resume'),t('copyRemaining'),t('discard')).then(choice=>{if(job!==j||j.state!=='held'||processing||canceling)return;if(choice===t('resume'))void resume();else if(choice===t('copyRemaining'))void copyRemaining();else if(choice===t('discard'))void discard();});}
async function stopAndKeep(){const j=job;if(!j||j.state!=='running'||preparing||canceling)return;await pause(true);while(processing)await sleep(10);if(job===j&&!canceling)offerHeld(j);}
async function pause(hold=false){
  if(!job)return;if(job.state==='running'||hold){job.state=hold?'held':'paused';update();if(!processing)await save(job);}
}
async function copyRemaining(){
  const j=job;if(!j||j.state==='running'||processing||canceling||preparing){warn('busy');return;}
  const e=vscode.window.activeTextEditor;
  if((!target(e,j)||hash(e.document.getText())!==j.expectedHash)&&!await confirm('staleCopy'))return;
  if(job!==j||processing||canceling)return;
  await vscode.env.clipboard.writeText(j.remaining.join(''));info('copied');
}
async function discard(){
  const j=job;if(!j||canceling||preparing)return;canceling=true;
  try{if(!await confirm('confirmDiscard')||job!==j)return;await pause(true);while(processing)await sleep(10);if(job!==j)return;job=null;await persist(undefined);update();info('discarded');}finally{canceling=false;}
}
// A replacement is transactional: validate the new clipboard/target first,
// then explicitly confirm before replacing the retained session. Never clear it on failure.
async function start(pick=false,replace=false){
  const old=job;
  if(preparing||canceling||processing||(old&&(!replace||old.state==='running'))){warn('active');return;}
  const e=vscode.window.activeTextEditor;
  if(!e||vscode.workspace.fs?.isWritableFileSystem(e.document.uri.scheme)===false||!cursorAt(e,e.document.offsetAt(e.selection.active))){warn('cursor');return;}
  const doc=e.document,offset=doc.offsetAt(e.selection.active),version=doc.version;preparing=true;update();let created;
  try{
    const raw=await readClipboard();if(raw===undefined)return;
    const mode=pick?await chooseMode(false):cfg().get('mode','word');if(!mode)return;
    const normalized=normalizeEol(raw,doc.eol===vscode.EndOfLine.CRLF?'\r\n':'\n');const units=splitUnits(normalized,mode);
    if(!units.length||units.length>20000||normalized.length>500000||units.join('')!==normalized){warn('large');return;}
    if(old&&!await confirm('confirmReplace'))return;
    if(job!==old||doc.isClosed||doc.version!==version||vscode.window.activeTextEditor!==e||!cursorAt(e,offset)){warn('changed');return;}
    const expectedText=doc.getText();created={uri:doc.uri.toString(),offset,done:0,total:units.length,remaining:units,expectedText,expectedHash:hash(expectedText),state:'paused',doc,column:e.viewColumn,version};
    job=created;await save(created);
  }finally{preparing=false;update();}
  if(created&&job===created)await resume(true);
}
const percent=j=>Math.floor(j.done*100/j.total);
function sessionLabel(j){return `${percent(j)}% (${j.done}/${j.total}) · ${j.uri}`;}
function canResume(e,j){return target(e,j)&&!e.document.isClosed&&vscode.workspace.fs?.isWritableFileSystem(e.document.uri.scheme)!==false&&j.offset<=e.document.getText().length&&hash(e.document.getText())===j.expectedHash&&e.selection.isEmpty&&e.selections.length===1;}
async function offerRecovery(j){
  if(job!==j||processing||preparing||canceling)return;
  const actions=[t('newInsertion'),t('copyRemaining'),t('keepSession')];
  const choice=await vscode.window.showWarningMessage('Exact Paste: '+t('unsafe')+' '+sessionLabel(j),...actions);
  if(job!==j||processing||preparing||canceling||j.state==='running')return;
  if(choice===actions[0])await start(false,true);
  else if(choice===actions[1])await copyRemaining();
}
async function resume(isNew=false){
  const j=job;if(!j||processing||canceling||preparing||j.state==='running')return;
  const e=vscode.window.activeTextEditor;
  if(!canResume(e,j)){await offerRecovery(j);return;}
  j.doc=e.document;j.column=e.viewColumn;j.version=e.document.version;j.expectedText=e.document.getText();
  const pos=j.doc.positionAt(j.offset);e.selection=new vscode.Selection(pos,pos);j.state='running';update();void info(isNew?'newStarted':'resumed');await run(j,e);
}
async function restore(){
  const j=job;if(!j){info('noSession');return;}
  if(processing||preparing||canceling||j.state==='running'){warn('busy');return;}
  const actions=[t('openAndResume'),t('copyRemaining'),t('newInsertion'),t('keepSession')];
  const choice=await vscode.window.showInformationMessage('Exact Paste: '+t('restore')+' · '+sessionLabel(j),...actions);
  if(job!==j||processing||preparing||canceling||j.state==='running')return;
  if(choice===actions[1])return copyRemaining();
  if(choice===actions[2])return start(false,true);
  if(choice!==actions[0])return;
  if(!canResume(vscode.window.activeTextEditor,j)){
    try{
      const uri=vscode.Uri.parse(j.uri);
      if(!['file','vscode-remote'].includes(uri.scheme))throw Error('not a saved file');
      const doc=await vscode.workspace.openTextDocument(uri);
      if(job!==j||processing||preparing||canceling||j.state==='running')return;
      if(doc.getText().length<j.offset||hash(doc.getText())!==j.expectedHash){await offerRecovery(j);return;}
      await vscode.window.showTextDocument(doc,{preview:false});
    }catch{if(job===j)await offerRecovery(j);return;}
  }
  if(job===j)await resume();
}
async function toggle(){if(job?.state==='running')return pause();if(job)return resume();return start();}
async function run(j,e){
  if(processing)return;processing=true;let lastSave=Date.now(),lastUpdate=0;
  try{
    while(job===j&&j.state==='running'&&j.remaining.length){
      const doc=j.doc,active=vscode.window.activeTextEditor;
      if(active!==e||doc.isClosed||doc.version!==j.version||!cursorAt(e,j.offset)){j.state='paused';warn('changed');break;}
      const unit=j.remaining[0],oldOffset=j.offset,oldVersion=j.version;
      const ok=await e.edit(b=>b.insert(doc.positionAt(oldOffset),unit),{undoStopBefore:true,undoStopAfter:true});
      if(!ok){j.state='held';warn('error');break;}
      const nextOffset=oldOffset+unit.length;
      const actual=doc.getText(new vscode.Range(doc.positionAt(oldOffset),doc.positionAt(nextOffset)));
      if(actual!==unit||doc.version!==oldVersion+1){j.state='held';warn('unsafe');break;}
      j.expectedText=j.expectedText.slice(0,oldOffset)+unit+j.expectedText.slice(oldOffset);j.offset=nextOffset;j.version=doc.version;j.done++;j.remaining.shift();
      if(vscode.window.activeTextEditor===e){if(!cursorAt(e,oldOffset)&&!cursorAt(e,j.offset)){j.state='paused';warn('changed');}else{const pos=doc.positionAt(j.offset);e.selection=new vscode.Selection(pos,pos);if(j.done%20===0||!j.remaining.length)e.revealRange(new vscode.Range(pos,pos));}}
      else if(j.state==='running')j.state='paused';
      if(Date.now()-lastSave>=500){j.expectedHash=hash(j.expectedText);await save(j);lastSave=Date.now();}
      if(Date.now()-lastUpdate>=100){update();lastUpdate=Date.now();}
      if(!j.remaining.length||j.state!=='running')break;
      let delay=Math.max(0,Math.min(2000,Number(cfg().get('delayMs',20))||0));do{const step=Math.min(50,delay);await sleep(step);delay-=step;}while(delay>0&&j.state==='running');
    }
    j.expectedHash=hash(j.expectedText);
    if(!j.remaining.length){const exact=j.doc.getText()===j.expectedText;job=null;await persist(undefined);if(exact)info('complete');else warn('unsafe');}
    else{if(j.state==='running')j.state='held';await save(j);}
  }catch{j.state='held';j.expectedHash=hash(j.expectedText);await save(j);warn('error');}
  finally{processing=false;update();}
}
async function feedback(){
  const actions=[t('emailSupport'),t('reportIssue'),t('viewSource')];
  const picked=await vscode.window.showQuickPick(actions.map((label,id)=>({label,id})),{placeHolder:t('feedback')});
  if(!picked)return;
  const urls=['mailto:darkness3806.working@gmail.com?subject=Exact%20Paste%20Feedback','https://github.com/Darkness2207/Exact-Paste/issues','https://github.com/Darkness2207/Exact-Paste'];
  if(!await vscode.env.openExternal(vscode.Uri.parse(urls[picked.id])))warn('linkFailed');
}
async function activate(context){
  ctx=context;lang=ctx.globalState.get(LANG,'en')==='vi'?'vi':'en';status=vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right,101);stopStatus=vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right,100);
  const handlers={play:()=>start(),insert:()=>start(true),pause:()=>pause(),resume,stop:stopAndKeep,mode:()=>chooseMode(),speed:chooseSpeed,copyRemaining,discard,preview,clear,language:async()=>{if(await chooseLanguage())guide();},guide,feedback,persistence:chooseStorage,newInsertion:()=>start(false,true),restore,toggle,shortcuts:()=>vscode.commands.executeCommand('workbench.action.openGlobalKeybindings','@ext:darkness2207.exact-paste')};
  ctx.subscriptions.push(status,stopStatus,...Object.entries(handlers).flatMap(([name,fn])=>['en','vi',''].map(l=>vscode.commands.registerCommand('exactPaste.'+name+(l?'.'+l:''),async()=>{try{await fn();}catch{warn('error');}}))),vscode.window.onDidChangeActiveTextEditor(e=>{if(job&&job.state==='running'&&(!target(e,job)||e.viewColumn!==job.column))void pause();}),vscode.workspace.onDidCloseTextDocument(doc=>{if(job&&job.uri===doc.uri.toString())void pause(true);}),vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('exactPaste.persistSessions')){if(!cfg().get('persistSessions',true))void persist(undefined);else if(!processing)void save(job);}}));
  await vscode.commands.executeCommand('setContext','exactPaste.language',lang);
  const r=ctx.workspaceState.get(KEY);if(cfg().get('persistSessions',true)&&validRecord(r)){job={...r,state:'held',expectedHash:r.hash,expectedText:undefined};const recovered=job;const action=t('restore');void vscode.window.showInformationMessage('Exact Paste: '+t('restored')+' '+sessionLabel(recovered),action).then(choice=>{if(job===recovered&&choice===action)void restore();});}else if(r)await persist(undefined);
  update();
  if(!ctx.globalState.get(ONBOARD,false)){await ctx.globalState.update(ONBOARD,true);await chooseLanguage();guide();}
}
async function deactivate(){if(job){await pause(true);while(processing)await sleep(10);await save(job);}await storageQueue;}
module.exports={activate,deactivate,normalizeEol,splitUnits};
