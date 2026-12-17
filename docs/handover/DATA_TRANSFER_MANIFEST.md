# Data Transfer Manifest (`docs/handover/DATA_TRANSFER_MANIFEST.md`)

## Dữ liệu ngoài Git và ngoài Database
| Đường dẫn tương đối | Số lượng file | Dung lượng | Trạng thái | Ghi chú |
|---|---|---|---|---|
| `Backend/src/Api/wwwroot/uploads/avatars/deab2f01a2b74b19925225881333708b/` | 2 | 144,482 bytes | Cần chuyển thủ công (nếu giữ avatar đã upload) | File upload runtime, không track trong Git |
| `.tmp/` | - | - | Không cần chuyển | File tạm |
| `ZhongWenHub_Dev` (SQL Server) | - | - | Không cần chuyển | Máy mới đã có CSDL |
