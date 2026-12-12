# Phần Mềm Quản Lý Thu Phí & Cư Dân Chung Cư BlueMoon

Hệ thống quản lý chung cư xây dựng bằng **Node.js + PostgreSQL + React**.

## Yêu cầu
- Node.js 20.19+ (khuyến nghị 24)
- PostgreSQL 18, chọn **một** trong hai cách:
  - **Cách A (khuyến nghị):** [Docker Desktop](https://www.docker.com/products/docker-desktop/), phải **đang chạy**
  - **Cách B:** PostgreSQL 18 cài thẳng trên máy (bản cài từ postgresql.org), xem [mục Cách B](#cách-b-postgresql-cài-sẵn-không-dùng-docker)

## Cài đặt CSDL lần đầu

### Cách A: dùng Docker
```bash
git clone https://github.com/minhpham1512/Nhom3_20261.git
cd Nhom3_20261/backend
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
npm run db:up                 # bật PostgreSQL 18 trong Docker, chờ tới khi sẵn sàng
npm install                   # cài Prisma, tự sinh Prisma Client
npm run db:deploy             # tạo bảng, ràng buộc, index từ prisma/migrations
npm run db:seed               # dữ liệu mẫu + tài khoản admin / Admin@123
```
CSDL chạy ở **localhost:5433** (không phải 5432, để không đụng PostgreSQL cài sẵn trên máy).
Kết nối bằng pgAdmin/DBeaver: host `localhost`, port `5433`, user `postgres`, mật khẩu `postgres`, database `bluemoon_db`.

### Cách B: PostgreSQL cài sẵn (không dùng Docker)
PostgreSQL cài từ bộ cài chạy ở cổng **5432**, mật khẩu của user `postgres` là mật khẩu **bạn tự đặt lúc cài** (không phải `postgres`).
```bash
git clone https://github.com/minhpham1512/Nhom3_20261.git
cd Nhom3_20261/backend
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
```
Sửa dòng `DATABASE_URL` trong `backend/.env`: đổi mật khẩu và đổi cổng `5433` thành `5432`:
```
DATABASE_URL="postgresql://postgres:<mật-khẩu-của-bạn>@localhost:5432/bluemoon_db?schema=public"
```
Mật khẩu có ký tự `@ # : / ? %` thì phải mã hóa URL (ví dụ `@` viết thành `%40`). Sau đó tạo CSDL rồi chạy tiếp như Cách A, **bỏ qua** `npm run db:up`:
```bash
psql -h localhost -p 5432 -U postgres -c "CREATE DATABASE bluemoon_db"   # hoặc tạo bằng pgAdmin
npm install
npm run db:deploy
npm run db:seed
```
Trên Windows, nếu lệnh `psql` không nhận, dùng đường dẫn đầy đủ `"C:\Program Files\PostgreSQL\18\bin\psql.exe"`. Các lệnh `db:up` / `db:down` chỉ dành cho Docker; với Cách B, PostgreSQL chạy như một dịch vụ Windows và tự bật cùng máy.

## Chạy ứng dụng
Mở **hai** cửa sổ terminal:
```bash
# Terminal 1: backend, http://localhost:3000
cd backend
npm run dev

# Terminal 2: frontend, http://localhost:5173
cd frontend
npm ci        # chỉ cần lần đầu hoặc khi package-lock.json thay đổi
npm run dev
```
Mở http://localhost:5173 và đăng nhập `admin` / `Admin@123`. Frontend gọi `/api/...` qua proxy của Vite sang cổng 3000, nên backend phải chạy trước. Chi tiết về frontend xem [frontend/README.md](./frontend/README.md).

Muốn thử API không cần giao diện: cài extension **REST Client** cho VS Code rồi mở các file trong [`backend/http/`](./backend/http/) (đăng nhập ở request đầu tiên của mỗi file).

## Lệnh thường dùng (chạy trong `backend/`)
| Lệnh | Khi nào dùng |
|---|---|
| `npm run dev` | Chạy API ở http://localhost:3000, tự khởi động lại khi sửa code |
| `npm run typecheck` | Kiểm tra type TypeScript |
| `npm run db:up` / `npm run db:down` | Bật / tắt CSDL trong Docker (chỉ Cách A). Tắt **không** mất dữ liệu |
| `npm run db:deploy` | Sau khi `git pull` có migration mới |
| `npm run db:generate` | Sau khi `schema.prisma` thay đổi |
| `npm run db:migrate -- --name ten_thay_doi` | Tạo migration mới sau khi sửa `schema.prisma` (xem [DATABASE.md](./DATABASE.md#4-thay-đổi-cấu-trúc-csdl)) |
| `npm run db:reset` | **Xóa sạch** dữ liệu, migrate lại và seed lại |
| `npm run db:studio` | Xem/sửa dữ liệu trên trình duyệt (http://localhost:5555) |

## Cấu trúc thư mục
```
Nhom3_20261/
├─ backend/
│  ├─ src/
│  │  ├─ app.ts           # khai báo middleware và gắn router của từng module
│  │  ├─ server.ts        # điểm vào, mở cổng PORT
│  │  ├─ modules/         # mỗi nghiệp vụ một thư mục: *.routes.ts (API + phân quyền),
│  │  │                   #   *.schema.ts (kiểm tra đầu vào bằng zod), *.service.ts (xử lý, truy vấn CSDL)
│  │  ├─ middleware/      # xác thực phiên, phân quyền theo vai trò, xử lý lỗi
│  │  └─ lib/             # dùng chung: kết nối CSDL, phiên, nhật ký, ngày tháng, phân trang
│  ├─ http/               # request mẫu để thử API bằng REST Client
│  ├─ prisma/
│  │  ├─ schema.prisma    # mô hình dữ liệu cho Prisma Client
│  │  ├─ migrations/      # lịch sử thay đổi CSDL, không sửa file đã merge
│  │  └─ seed.sql         # dữ liệu mẫu
│  ├─ generated/          # Prisma Client tự sinh khi npm install — không commit, không sửa tay
│  ├─ prisma.config.ts    # cấu hình Prisma (đọc DATABASE_URL từ .env)
│  ├─ .env.example        # mẫu biến môi trường, chép thành .env
│  ├─ .env                # tạo từ .env.example trên máy mỗi người — không commit
│  ├─ package.json
│  └─ package-lock.json   # khóa phiên bản thư viện — phải commit khi thay đổi
├─ frontend/              # React + Vite + TypeScript + Tailwind CSS
├─ shared/                # type TypeScript sinh từ doc/swagger.yaml, dùng chung FE–BE
├─ doc/
│  ├─ swagger.yaml        # đặc tả API, OpenAPI 3.1
│  └─ uml/                # biểu đồ use case, sequence, activity (PlantUML)
├─ docker-compose.yml     # PostgreSQL 18 cho máy dev
├─ DATABASE.md
└─ README.md
```

## Xử lý sự cố
| Lỗi | Cách xử lý |
|---|---|
| `Cannot connect to the Docker daemon` hoặc `failed to connect to the docker API` | Mở Docker Desktop, chờ khởi động xong rồi chạy lại |
| `port is already allocated` (cổng 5433) | Đổi cổng trong `docker-compose.yml` (phần `ports`) **và** trong `DATABASE_URL` của `backend/.env` cho khớp nhau |
| Prisma báo `P1001: Can't reach database server` | CSDL chưa bật (Cách A: `npm run db:up`; Cách B: kiểm tra dịch vụ `postgresql-x64-18` trong Services), hoặc `.env` ghi sai cổng |
| Prisma báo `P1000: Authentication failed` | Sai mật khẩu trong `DATABASE_URL`. Cách B dùng mật khẩu bạn đặt lúc cài PostgreSQL. Lưu file `.env` (Ctrl+S) rồi chạy lại |
| Frontend báo `Cannot find native binding` khi `npm run dev` | Gói cài bị hỏng: xóa `frontend/node_modules` rồi chạy lại `npm ci` |
| Lập danh sách phải nộp báo `NO_ACTIVE_FEE` dù đã có khoản thu | Khoản thu chưa có mốc đơn giá áp dụng cho kỳ đó (dữ liệu seed hiện chưa có đơn giá). Giao diện luôn đặt đơn giá mới có hiệu lực từ **tháng sau**, nên muốn lập kỳ tháng hiện tại thì gọi `PATCH /api/fees/{id}` với `effectiveFrom` là ngày đầu tháng (xem [`backend/http/fees.http`](./backend/http/fees.http)) |
| Đăng nhập báo sai dù gõ `admin` / `Admin@123` | Chưa chạy `npm run db:seed`, hoặc backend chưa chạy ở cổng 3000 |
| `npm warn install-scripts ... not yet covered by allowScripts` khi `npm install` | Bỏ qua, Prisma vẫn chạy bình thường |
| Muốn xóa sạch CSDL làm lại từ đầu | `npm run db:reset` (**mất toàn bộ dữ liệu**, migrate và seed lại). Với Docker có thể dùng `docker compose down -v` rồi cài lại từ `npm run db:up` |

## Quy trình đóng góp
- Nhánh tạo từ `main`, tên không dấu: `feature/...`, `fix/...`.
- Commit theo dạng `feat: ...`, `fix: ...`, `docs: ...`.
- Mọi thay đổi vào `main` đều phải qua Pull Request và có ít nhất 1 người duyệt. **Không push thẳng lên `main`.**
- Muốn đổi cấu trúc CSDL thì chỉ tạo migration mới, **không sửa migration đã merge** (xem [DATABASE.md](./DATABASE.md#4-thay-đổi-cấu-trúc-csdl)).

## Tài liệu
- [Thiết kế CSDL (DATABASE.md)](./DATABASE.md)
- [Đặc tả API (doc/swagger.yaml)](./doc/swagger.yaml): xem dạng trang tài liệu bằng một trong hai cách:
  - Cài extension OpenAPI/Swagger cho VS Code (ví dụ *OpenAPI (Swagger) Editor*), mở `swagger.yaml` rồi bật chế độ preview.
  - Mở [Swagger Editor](https://editor.swagger.io/) và dán nội dung file vào.
- Migration (nguồn sự thật của cấu trúc CSDL): [`backend/prisma/migrations/`](./backend/prisma/migrations/)
- Dữ liệu mẫu: [`backend/prisma/seed.sql`](./backend/prisma/seed.sql)
- Biểu đồ UML: [`doc/uml/`](./doc/uml/), mở bằng extension *PlantUML* cho VS Code (cần Java), nhấn `Alt+D` để xem
- Request mẫu thử API: [`backend/http/`](./backend/http/)
