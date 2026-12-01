# Build and QA / Đóng gói và kiểm thử

English: Install Node.js and npm, run `npm install -g @vscode/vsce` (network required once), `npm test`, then `vsce package --no-dependencies`. Upload the resulting VSIX manually only after real VS Code QA. No publishing credentials are necessary for local packaging. The included VSIX is manually assembled for testing, not official vsce output.

Tiếng Việt: Cài Node.js/npm, chạy `npm install -g @vscode/vsce` (cần mạng lần đầu), `npm test`, sau đó `vsce package --no-dependencies`. Chỉ upload gói sau khi QA VS Code thực tế. VSIX đi kèm đóng thủ công để test, chưa phải gói chính thức vsce.

QA: Both languages; toolbar mode/speed; exact insertion with Unicode, LF/CRLF, indentation; undo/redo; pause, stop and resume with changed clipboard; preview of HTML as text; clear current clipboard and Win+V history with disposable test entries (including pinned; verify warning if blocked); cancel buffer independent of clipboard; save file, reload window, recover and resume; mismatch blocks; disable session persistence. Close old extension session before uninstalling local-tools.exact-paste (new publisher ID).


## 1.3.1 focused regression / Nghiệm thu trọng tâm

- Pause: Stop disappears from toolbar dropdown and status bar; Resume still works.
- Pause → screenshot (Win+Shift+S) → return to unchanged editor → Resume old text. Preview reports no text if Windows exposes no text. Actual Windows capture must be tested; mocks only emulate empty/failed clipboard reads.
- Retain a session, edit its original file, then Resume: recovery choices appear. Start New Insertion with fresh text, confirm; old inserted text is not removed. Decline confirmation or use an image-only clipboard: old buffer survives.
- Save file, exit VS Code, reopen the same workspace, choose Restore Saved Session → Open Original & Resume. Test mismatched file separately. RAM Only should not restore after exit.
- Switch EN/VI, test both shortcuts, verify native Keyboard Shortcuts; change keybindings if conflicting.
- Recheck all 1.3.0 accepted functions, including clear history on real Windows. Do not publish until user QA passes.

## Editing descriptions / Sửa mô tả

Edit README.md (Marketplace Details), CHANGELOG.md, the `description` field in package.json, or EN/VI pairs in strings.js. Keep LICENSE unchanged and privacy statements accurate. After creating a public support email/repository, add real contact details to README and manifest (`bugs`/`repository` as applicable). Do not add guessed addresses. Package again with vsce from this source folder. Never upload a token or PAT into the extension.

## 1.3.2 — Release checklist / Checklist phát hành

- Reopen storage/mode/language pickers: check mark must reflect the actual setting. Cancel must not change anything. Change speed and verify the confirmation.
- RAM test: pause text A, save the file, exit all VS Code windows, copy text B, reopen the same workspace. Play should start B, not resume A. Disk test: same steps but choose disk; Resume should use A if the saved file matches.
- Open Support & Feedback; test each link only after creating the public repository. No clipboard data should be included. The assumed repository is `https://github.com/Darkness2207/Exact-Paste`.
- Verify both languages, previous QA, and no changes to the core or Windows clipboard clearing. The included VSIX is a local QA package, not a Marketplace-ready official vsce build.
- Tạo repo Public tên Exact-Paste tại https://github.com/new (không tạo README, license hoặc gitignore tự động). Chỉ đưa nội dung thư mục source lên GitHub; xem git status trước khi commit. Repo và email được khai báo trong package.json, README.md và extension.js.
- Đóng gói chính thức từ source: `npm test`, `npx --yes @vscode/vsce package --no-dependencies`. Kiểm tra file mới bằng `code --install-extension .\exact-paste-1.3.2.vsix --force`, Reload Window rồi nghiệm thu. Không dùng VSIX thử đi kèm để upload Marketplace.
- Upload thủ công tại https://marketplace.visualstudio.com/manage/publishers/darkness2207 sau USER PASS. Không cần PAT để đóng gói và upload qua web. Giữ nguyên publisher/name, tăng version cho lần phát hành sau.
