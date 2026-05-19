# I. Primer

## 1. TL;DR kiểu Feynman

- Dự án này đã bỏ Git tracking file DuckDB, nhưng UI/API vẫn còn nhiều route cũ gọi DuckDB.
- Repo upstream `costco-app-thv` có nhiều tính năng hơn: login, users, dashboard, export/import config, export bảng công, fix PN/LP/ca, sync nghỉ tháng trước.
- Mục tiêu full implement là: giữ UI hiện tại, port toàn bộ hành vi cần thiết sang Convex, không quay lại DuckDB runtime.
- Mình sẽ giữ đường dẫn API hiện tại nếu UI đang gọi, nhưng bên trong route sẽ đọc/ghi Convex hoặc chuyển thẳng UI sang Convex hook khi ít rủi ro hơn.
- Dữ liệu từ upstream GitHub không có `costco.duckdb` thật; chỉ có seed/script/Excel, nên sẽ chuyển seed/config upstream thành JS/Convex seed, còn dữ liệu thật cần file DB hoặc Excel user cung cấp.
- Sau implementation sẽ chạy `bunx tsc --noEmit 2>&1 | Select-Object -First 10`, static review, rồi commit local lên `master`, không push.

## 2. Elaboration & Self-Explanation

Hiện tại dự án đã có backend Convex và đã thêm một phần logic upstream vào `convex/attendance.ts`, nhưng phần UI chính vẫn gọi các endpoint `/api/...`. Nhiều endpoint trong `src/app/api/**` vẫn import `getConn` từ `src/lib/db.ts`, tức là nếu user bấm nút trên UI thì app vẫn có thể mở DuckDB local.

Full implement nghĩa là phải biến Convex thành source of truth hoàn chỉnh: tháng, phòng ban, ca làm, loại nghỉ, nhóm đặc thù, nhân viên, phân bổ, validate, export, dashboard và lock đều phải đọc/ghi Convex. Upstream chỉ là nguồn logic/behavior; không copy lại giao diện trang trí, icon, màu, spacing nếu dự án này đã có style riêng.

## 3. Concrete Examples & Analogies

Ví dụ: upstream có `/api/distribution/fix-pn-count` chạy SQL trên `distribution_results`. Bên này sẽ có route cùng path để UI hoặc future button gọi được, nhưng route sẽ gọi Convex mutation `api.attendance.fixPnCountBatch` theo batch. Output vẫn trả JSON dạng `{ ok, processed, fixed }` để frontend dễ dùng.

Analogy: upstream là bản hướng dẫn vận hành nhà máy cũ dùng máy DuckDB. Full implement là thay toàn bộ dây chuyền sang máy Convex, nhưng nhân viên ở giao diện vẫn bấm những nút quen thuộc.

# II. Audit Summary (Tóm tắt kiểm tra)

- Observation: upstream `master` là commit `0d68ba4d81b0a459f4ea06be66b4a6d906f72e4e`.
- Observation: upstream có nhiều route hơn current: auth/users/dashboard/export/import/fix distribution/month lock.
- Observation: current có nhiều route cùng tên, nhưng đa số vẫn là DuckDB legacy vì import `getConn` từ `@/lib/db`.
- Observation: upstream GitHub clone không có file `data/costco.duckdb`; chỉ có script, Excel, và seed trong `src/lib/db.ts`.
- Observation: current đã có `convex/upstreamSeedData.ts`, `convex/attendance.ts` fix mutations bước đầu, và đã bỏ tracking `data/costco.duckdb*`.
- Inference: Chưa thể nói “xong hết” vì route/UI chưa được wire Convex-native đầy đủ.
- Decision: Triển khai theo từng module nhưng trong một phase full parity, ưu tiên route đang user-facing trước, rồi tới admin/debug/export.

# III. Root Cause & Counter-Hypothesis (Nguyên nhân gốc & Giả thuyết đối chứng)

## 1. Root Cause Confidence (Độ tin cậy nguyên nhân gốc)

High — bằng chứng trực tiếp từ `Grep` cho thấy `src/app/api/**` vẫn dùng `getConn`, trong khi backend Convex mới chỉ có capability chưa thay hết runtime path.

## 2. 5/8 câu Root Cause bắt buộc

1. Triệu chứng expected vs actual:
   - Expected: app refactor Convex không còn phụ thuộc DuckDB runtime và có đủ behavior upstream.
   - Actual: nhiều endpoint vẫn DuckDB legacy; nhiều route upstream thiếu hẳn.
2. Phạm vi ảnh hưởng:
   - API, UI wiring, import/export, dashboard, auth, user management, distribution tools, month lock.
3. Tái hiện ổn định:
   - Có. Grep `getConn` trong `src/app/api` luôn ra nhiều route legacy.
4. Mốc thay đổi gần nhất:
   - Commit `1d9f322` mới port một phần logic Convex và untrack DuckDB data.
5. Dữ liệu thiếu:
   - Không có file DuckDB thật từ upstream GitHub để import dữ liệu production-like.
6. Giả thuyết thay thế:
   - Chỉ cần giữ route DuckDB vì đã ignore DB. Không đủ vì route vẫn ghi WAL local và không dùng Convex.
7. Rủi ro nếu fix sai:
   - UI response shape lệch, export sai số liệu, lock không chặn đủ mutation, hoặc mapping token/shift sai.
8. Tiêu chí pass/fail:
   - Pass khi route user-facing không còn DuckDB runtime, missing route upstream được port/đánh dấu out-of-scope rõ, typecheck pass, và Git không track DuckDB data.

## 3. Counter-Hypothesis (Giả thuyết đối chứng)

- Có thể xóa toàn bộ `src/app/api` và chuyển UI sang Convex hook. Không chọn làm mặc định vì scope lớn, dễ vỡ UI; chỉ áp dụng nơi component đã dễ chuyển.
- Có thể bỏ auth/users vì current chưa dùng. Không chọn nếu mục tiêu là parity upstream full; sẽ port tối thiểu nhưng giữ UI style hiện tại.

# IV. Proposal (Đề xuất)

## 1. Nguyên tắc

- Convex là source of truth.
- Không copy UI/icon/style upstream nếu chỉ là trang trí.
- Giữ API response contract cũ khi frontend hiện tại đang phụ thuộc.
- Batch các mutation lớn, có `processed/fixed/hasMore`.
- Không fetch all rồi filter khi có index; nếu cần schema/index mới thì thêm tối thiểu.
- Không xóa file local user-owned; chỉ bỏ tracking/ignore nếu liên quan DuckDB data.

## 2. Sơ đồ chuyển đổi

```mermaid
flowchart TD
  A[UI hiện tại] --> B[/api wrapper]
  B --> C[Convex query/mutation]
  C --> D[Convex tables]
  E[Upstream logic] --> F[Convex helpers]
  F --> C
  G[DuckDB legacy] --> H[Remove runtime dependency]
```

## 3. Nhóm implementation

### a) Data/Seed parity

- Hoàn thiện `convex/upstreamSeedData.ts` theo seed upstream:
  - departments.
  - work schedules.
  - leave types.
  - special groups.
  - allocation rules.
- Thêm mutation idempotent `seedUpstreamDefaults` để upsert theo code/name thay vì chỉ seed khi bảng trống.
- Kết luận rõ: nếu cần dữ liệu thật từ DuckDB, user phải cung cấp file `.duckdb` hoặc Excel; GitHub upstream không có DB tracked.

### b) Month API + lock

- Port `/api/months`, `/api/months/[id]`, `/api/months/copy`, `/api/months/[id]/lock` sang Convex.
- Bổ sung `locked` trong context/UI nếu thiếu.
- Chặn mutation tháng locked ở backend Convex.
- Không xóa/sửa tháng locked; finalized vẫn không unlock.

### c) Master data APIs

Port Convex-native cho:

- `/api/departments`, `/api/departments/[id]`, `/api/departments/import`, `/api/departments/export`
- `/api/shifts`, `/api/shifts/[id]`, `/api/shifts/import`, `/api/shifts/export`
- `/api/leave-types`, `/api/leave-types/[id]`, `/api/leave-types/import`, `/api/leave-types/export`
- `/api/special-groups`, `/api/special-groups/[id]`, `/api/special-groups/import`, `/api/special-groups/export`
- `/api/alloc-rules`, `/api/alloc-rules/[id]`, `/api/alloc-rules/import`, `/api/alloc-rules/export`

### d) Employees/import/sync

- Port `/api/employees*` sang Convex-native:
  - list/page.
  - create/update/delete/bulk/bulk-set-field.
  - import Excel dùng `xlsx`, ghi qua `convex/imports.importBatch`.
  - export Excel từ Convex snapshots.
  - relink phòng ban.
  - `/api/employees/sync-nghi-thang-truoc`.
- Giữ response shape đang được `ImportEmployees.tsx` dùng.

### e) Distribution pipeline

- Port các route:
  - `/api/distribution/status`
  - `/api/distribution/clear`
  - `/api/distribution/run-all`
  - `/api/distribution/step/1..7`
  - `/api/distribution/validate`
  - `/api/distribution/invalidate-after`
  - `/api/distribution/preview`
  - `/api/distribution/run`
- Map step hiện tại sang Convex:
  - Step xem data: `imports/getMonthSnapshots`.
  - Step phân bổ: `attendance.allocateRestDaysBatch`.
  - Step chia ca: `attendance.assignShiftsBatch`.
  - Step OT/trễ: `attendance.distributeLateOTBatch`.
  - Step giờ vào/ra: `attendance.generateInOutBatch`.
  - Step kết quả: `attendance.getEntriesPage`.
  - Validate: `validation.runAllChecks` batch + stats.
- Lưu progress trong `month.settings.pipeline` thay vì DuckDB `distribution_status`.

### f) Distribution maintenance tools

Thêm route wrapper cho Convex mutations đã/đang có:

- `/api/distribution/fix-pn`
- `/api/distribution/fix-pn-count`
- `/api/distribution/fix-lp-after-pn`
- `/api/distribution/fix-lp-balance`
- `/api/distribution/fix-consecutive`
- `/api/distribution/fix-shift-balance`
- `/api/distribution/edit-day`
- `/api/distribution/dept-summary`

Nếu UI hiện tại chưa có nút, chỉ thêm nút khi upstream có functional gap rõ và dùng style hiện tại.

### g) Export/report/dashboard

- Port:
  - `/api/config/export`
  - `/api/distribution/export`
  - `/api/distribution/export/all-steps`
  - `/api/dashboard`
- Implement `export-attendance` không còn placeholder nếu upstream có page thật; giữ style current.
- Dùng `xlsx` hiện có, không thêm lib chart nếu không cần; nếu dashboard cần chart và current chưa có dependency upstream như `recharts`, ưu tiên bảng/card hiện tại hoặc xin approval nếu thêm dependency.

### h) Auth/users

- Port tối thiểu parity:
  - `/login`
  - `/api/auth/login`
  - `/api/auth/logout`
  - `/api/auth/me`
  - `/api/users`
  - `/api/users/[id]`
- Vì current dùng Convex, ưu tiên lưu users/session theo Convex hoặc Next cookie signed session.
- Không hardcode secret; nếu thiếu `AUTH_SECRET`, fail rõ ràng.
- Nếu user không cần auth ngay, vẫn thêm backend/page tối thiểu theo upstream nhưng không restyle app shell.

### i) Remove DuckDB runtime path

- Sau khi wrappers đã Convex-native, xóa hoặc cô lập:
  - `src/lib/db.ts`
  - `src/lib/stepHelpers.ts` nếu không còn dùng.
  - scripts DuckDB migration nếu không còn cần.
  - `convex/duckdbMigration.ts` nếu không còn cần migration legacy.
  - dependencies `duckdb`, `duckdb-async`.
- Rà `Grep getConn|duckdb|distribution_results`.

# V. Files Impacted (Tệp bị ảnh hưởng)

## 1. Backend Convex

- Sửa: `convex/schema.ts` — thêm bảng/field/index cần thiết cho users/sessions/pipeline/import/export nếu thiếu.
- Sửa: `convex/months.ts` — month CRUD/copy/lock/progress.
- Sửa: `convex/attendance.ts` — distribution steps, fix tools, edit-day, clear/status helpers.
- Sửa: `convex/validation.ts` — validate batch/status/result parity.
- Sửa: `convex/imports.ts` — Excel import mapping/sync employees.
- Sửa: `convex/departments.ts`, `convex/workSchedules.ts`, `convex/employees.ts` — CRUD/export/import helpers.
- Thêm/Sửa: `convex/upstreamSeedData.ts`, `convex/seeds.ts` — upstream seed parity.
- Thêm: `convex/users.ts` hoặc `convex/auth.ts` — user/session parity nếu triển khai Convex users.

## 2. API wrappers

- Sửa nhiều file trong `src/app/api/**/route.ts` — thay DuckDB SQL bằng Convex calls, giữ response shape.
- Thêm route còn thiếu theo upstream list.
- Xóa route debug/legacy chỉ khi không còn caller và không còn parity cần giữ.

## 3. UI wiring

- Sửa: `src/context/AppContext.tsx` — activeMonthLocked/session/user nếu cần.
- Sửa: `src/components/Topbar/Topbar.tsx` — locked state/user session nếu cần.
- Sửa: `src/components/pages/ConfigMonth/ConfigMonth.tsx` — lock/unlock wiring.
- Sửa: `src/components/pages/AutoAlloc/AutoAlloc.tsx` — fix/export/status actions nếu thiếu.
- Sửa: `src/components/pages/ImportEmployees/ImportEmployees.tsx` — Convex-native route response compatibility.
- Thêm/Sửa: Dashboard, ExportAttendance, UserManagement nếu current đang placeholder/missing.
- Không đổi CSS/icon/layout nếu không cần cho behavior.

## 4. Cleanup

- Sửa: `package.json`, lockfile — gỡ DuckDB deps nếu không còn import.
- Xóa/cô lập: `src/lib/db.ts`, `src/lib/stepHelpers.ts`, DuckDB scripts/migration nếu không còn dùng.

# VI. Execution Preview (Xem trước thực thi)

1. Chốt route inventory upstream/current làm checklist.
2. Port month APIs + lock trước vì các module khác phụ thuộc active month.
3. Port master data CRUD/import/export.
4. Port employees import/list/export/sync.
5. Port distribution status/run/steps/validate/fix/export.
6. Port dashboard/export pages/user auth.
7. Rà toàn bộ `getConn`, `duckdb`, `distribution_results`.
8. Gỡ DuckDB dependency nếu không còn dùng.
9. Typecheck theo rule repo.
10. Commit local.

# VII. Verification Plan (Kế hoạch kiểm chứng)

- Không chạy lint/unit/build theo rule repo.
- Chạy:
  - `bunx tsc --noEmit 2>&1 | Select-Object -First 10`
- Static verification:
  - `Grep getConn|duckdb|distribution_results` không còn trong runtime path.
  - `git ls-files | Select-String '^data/.*duckdb'` không ra kết quả.
  - Route upstream missing list được port hoặc có lý do out-of-scope.
  - Lock month chặn create/update/delete/import/distribution/edit.
  - Export routes trả file từ Convex data.
  - Step pipeline trả response shape UI đang dùng.

# VIII. Todo

- [ ] Port month CRUD/copy/lock sang Convex-native.
- [ ] Port master data CRUD/import/export.
- [ ] Port employee CRUD/import/export/sync.
- [ ] Port distribution steps/status/run/validate.
- [ ] Port distribution fix/edit/dept-summary/export.
- [ ] Port dashboard/config export/export attendance.
- [ ] Port auth/users hoặc xác nhận mode tối thiểu.
- [ ] Hoàn thiện upstream seed idempotent.
- [ ] Gỡ DuckDB runtime/dependency khi không còn import.
- [ ] Chạy typecheck.
- [ ] Commit local lên `master`.

# IX. Acceptance Criteria (Tiêu chí chấp nhận)

- Không còn route user-facing gọi DuckDB.
- Missing route upstream được port đầy đủ hoặc được ghi rõ out-of-scope có lý do.
- UI hiện tại không bị restyle.
- Dữ liệu seed/config upstream có trong JS/Convex seed.
- Nếu không có DuckDB thật từ GitHub thì báo rõ không thể migrate dữ liệu thật; không giả vờ đã migrate.
- Typecheck pass.
- Có commit local, không push.

# X. Risk / Rollback (Rủi ro / Hoàn tác)

- Rủi ro route response shape lệch: giảm bằng cách giữ JSON contract cũ.
- Rủi ro auth thêm rộng: triển khai tối thiểu và không ép flow nếu chưa cần.
- Rủi ro export Excel sai: đối chiếu column name với upstream, không đổi UI.
- Rollback: revert commit full implementation hoặc tách commit theo module để dễ revert.

# XI. Out of Scope (Ngoài phạm vi)

- Không push GitHub.
- Không migrate dữ liệu thật nếu không có file DuckDB/Excel thật.
- Không redesign UI.
- Không chạy production migration/deployment.

# XII. Open Questions (Câu hỏi mở)

- Có cần bật auth/login ngay trong app hiện tại không, hay port route/page nhưng chưa enforce middleware?
- Nếu bạn có file `costco.duckdb` thật từ upstream/local, có muốn mình import dữ liệu đó vào Convex thay vì chỉ dùng seed GitHub không?
