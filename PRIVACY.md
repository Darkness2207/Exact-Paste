# Privacy / Quyền riêng tư

## English
Exact Paste reads clipboard text only on explicit insertion or preview, writes it only on explicit copy/clear commands, and calls Windows history APIs only after a clear confirmation. No automatic network requests, telemetry, analytics, account or external runtime service. Unfinished clipboard text, file URI, cursor offset, counts and document hash are stored locally in plaintext workspace storage by default; language is stored in global state, and preferences in VS Code settings. Disable Session Storage or cancel a session to remove its logical checkpoint; deletion does not guarantee physical erasure of backups or storage remnants. Do not store secrets in a session if this is a concern. Preview text remains in a read-only panel until closed. Windows history deletion may fail or be incomplete; the extension does not access or erase remote copies.

## Tiếng Việt
Exact Paste chỉ đọc clipboard khi chủ động chèn/xem trước; chỉ ghi khi sao chép/xóa; chỉ gọi API lịch sử Windows sau xác nhận xóa. Không tự gọi mạng, telemetry, phân tích, tài khoản hay dịch vụ ngoài. Mặc định lưu phần clipboard chưa chèn, URI, vị trí, số bước và hash tài liệu dạng thuần trong vùng lưu workspace cục bộ; ngôn ngữ lưu global state và tùy chọn lưu trong Settings. Tắt Lưu tiến trình hoặc hủy lượt chèn để xóa bản lưu logic; không cam kết xóa vật lý khỏi sao lưu hay tàn dư lưu trữ. Không lưu bí mật nếu lo ngại. Nội dung xem trước còn trong panel đến khi đóng. Xóa lịch sử Windows có thể không đầy đủ; không truy cập/xóa bản sao từ xa.

## 1.3.1
Starting a new session replaces the retained checkpoint only after validating the new text and receiving confirmation. No image data is collected or stored by Exact Paste. / Lượt mới chỉ thay bản lưu cũ sau khi kiểm tra văn bản và xác nhận. Exact Paste không thu thập hay lưu dữ liệu hình ảnh.

## 1.3.2 — Support / Hỗ trợ
Support links open a browser or mail app only on explicit selection. Email contains a fixed subject, no clipboard, file paths, or diagnostics. GitHub and mail services have their own privacy policies. No telemetry.

Liên kết hỗ trợ chỉ mở trình duyệt hoặc email khi người dùng chọn. Email có tiêu đề cố định, không đính kèm clipboard, đường dẫn hay dữ liệu chẩn đoán. GitHub và dịch vụ email có chính sách riêng. Không telemetry.
