# WSUS Central Monitoring — UI/UX Audit & Refactoring Recommendations

**สถานะเอกสาร:** Audit & Architecture Recommendation (Phase ก่อน Refactoring — ยังไม่มีการแก้ไข Source Code)  
**ขอบเขตการตรวจสอบ:** Application ทั้งหมดใน `d:\code\wsus-portal` (App Router, Layout, Navigation, Shared Components, 9 Feature Modules, Data Aggregation Layer, Prisma Schema และ Demo Dataset)

> **หมายเหตุวิธีการตรวจสอบ (Audit Methodology):**  
> ระหว่างการตรวจสอบ Chrome Remote Debugging ไม่เปิดใช้งานบนเครื่อง (`DevToolsActivePort ENOENT`) และโปรเจกต์ไม่ได้ติดตั้ง Playwright (งดติดตั้ง dependencies เพิ่มตามข้อกำหนด) ดังนั้นผลการประเมินทั้งหมดจึงอ้างอิงจาก **การตรวจสอบ Source Code จริงทุกไฟล์แบบละเอียด** ร่วมกับ **การรันทดสอบ `lib/services/wsus-service.ts` และ `lib/mock/dataset.ts` กับข้อมูลจริงใน PostgreSQL** เพื่อตรวจจับความผิดปกติของโครงสร้าง การคำนวณ และความซ้ำซ้อนโดยตรง

---

## Section 1: Executive Summary

จากการตรวจสอบ Source Code และผลลัพธ์การคำนวณจริงของระบบ WSUS Monitoring Portal พบว่า **สถาปัตยกรรมปัจจุบันถูกออกแบบผิดจุดประสงค์หลัก (Product Paradigm Mismatch)** กล่าวคือ ระบบถูกสร้างในรูปแบบ **Multi-Server WSUS Administration Console** ที่เน้นการสลับ Server, การบริหารจัดการราย Server และการเขียน/สั่งงาน (CRUD, Approve/Decline, Trigger Sync) มากกว่าการเป็น **Centralized Enterprise WSUS Monitoring Dashboard** ("One Central Dashboard, All WSUS Servers, One Unified View")

### สรุปปัญหาวิกฤต 5 ประการที่พบจริง

1. **ลำดับความสำคัญหน้าแรก (First-Screen Hierarchy) ล้มเหลว**
   - หน้า Dashboard (`/`) เปิดมาด้วย KPI Card 8 ใบที่มีน้ำหนักทางสายตาเท่ากันหมด (`kpi-grid.tsx`) ตามด้วยกราฟขนาดเต็ม 6 กราฟ (`monitoring-charts.tsx`) ทำให้ตาราง `WSUS Server Health Overview` และรายการความผิดปกติสำคัญ (เช่น `PT3-WSUS01` ที่ `degraded` และ `lastSyncStatus: failed` รวมถึง Compliance เพียง `40.7%`) **ถูกดันลงไปอยู่ด้านล่างเกิน 1,400px**
   - คำถามสำคัญ 7 ข้อของผู้ดูแลระบบไม่สามารถตอบได้ทันทีในหน้าจอแรก เช่น จำนวน `Missing Security Updates` (`171`) และ `Non-Compliant Clients` (`112`) ถูกซ่อนไปไว้ในหน้า `/compliance` ส่วน `Pending Reboots` (`40`) ถูกซ่อนเป็นข้อความตัวเล็กใน subtitle ของการ์ด `Total Managed Clients`
2. **ความผิดปกติของการรวมข้อมูลหลาย Server (Data Aggregation Defects)**
   - **การนับ KB ซ้ำตามจำนวน Server:** Demo Dataset มีอัปเดตจริงเพียง **75 KB** (`55` approved) แต่ถูกขยายเป็น **295 แถว** (`214` approved) ในตาราง `Update` (1 แถวต่อ 1 Server) ส่งผลให้ Dashboard นับ `Total Approved Updates = 214 of 295` และหน้า `/updates` แสดงแพตช์ตัวเดียวกันซ้ำ **5 แถว** (เช่น `KB5048685` โผล่ซ้ำ 5 ครั้ง)
   - **ตัวเลข Compliance ขัดแย้งกันรุนแรงและคำนวณบิดเบือน:** `overallComplianceRate` บน `/` และ `/compliance` รายงาน **`67.7%`** (คำนวณจากสัดส่วน `installed / required` ของ status rows) ในขณะที่จำนวน Client ที่ผ่านเกณฑ์ `compliant` มีเพียง **`8 / 160` เครื่อง (`5.0%`)** และ `not_approved` optional updates ถูกนำไปนับเป็น `needed` ทำให้ Server ที่ควรสุขภาพดีอย่าง `PT1-WSUS01` ได้ Compliance เพียง `77.8%` (`non_compliant`)
   - **สูตร KPI ที่ทำให้สับสนและค่าเฉลี่ยแบบไม่ถ่วงน้ำหนัก:** KPI `Pending Updates` แสดงค่า **`654`** แต่ subtitle เขียนว่า `"423 needed / 62 reboot"` (`423 + 62 = 485 != 654` เพราะ `62` pending-reboot ถูกนับรวมใน `installed` แล้ว) และใน `getReportData()` (`lib/services/wsus-service.ts`) มีการใช้ค่าเฉลี่ยเลขคณิตแบบไม่ถ่วงน้ำหนักของเปอร์เซ็นต์ Server/Client แทนการคำนวณจากผลรวมต้นทางจริง
3. **ความซ้ำซ้อนของ Navigation, Server Selector และ Admin Actions**
   - มีตัวเลือก WSUS Server ซ้ำซ้อนถึง **4 จุด** (`AppSidebar`, `AppHeader`, Dropdown กรอง Server ภายในหน้า `/clients`, `/updates`, `/reports`, `/activity-logs` และปุ่ม `Focus` ในตาราง Dashboard) พร้อมระบบเก็บ Cookie (`wsus_selected_server`) ที่ทำให้ผู้ใช้ติดอยู่ในบริบทของ Server เดียวโดยไม่รู้ตัว
   - มี Route หลักถึง **9 หน้า (20 ลิงก์ใน Sidebar)** ที่นำเสนอข้อมูลทับซ้อนกันระหว่าง `/servers`, `/synchronization`, `/activity-logs` และระหว่าง `/clients` กับ `/compliance`
   - ปะปน **Administration Actions** (`Add/Edit/Delete Server`, `Approve/Decline Update`, `Sync Now`) เข้ามาในหน้า Monitoring ทั้งที่ไม่ใช่ขอบเขตของ Central Monitoring Platform
4. **ภาวะ Card Fatigue, Visual Clutter และ Dead/Decorative Chrome**
   - การ์ด KPI ใส่ Mini Sparkline ที่สังเคราะห์จากค่าคงที่หรือตัวแปรที่ไม่เกี่ยวข้อง (เช่น `total-servers` พล็อต `[5, 5, 5, ...]` และ `approved-updates` ใช้ `installedUpdates / 20`)
   - หน้า `/compliance` บีบการ์ด 7 ใบไว้ในแถวเดียว (`xl:grid-cols-7`), หน้า `/clients` และ `/updates` มีแถบ Filter ยาวถึง 7 ช่องต่อแถว, และเมนู User Profile (`SecOps Admin / secops@corp.local`) เป็นข้อมูลจำลองที่ไม่ได้ผูกระบบยืนยันตัวตน
5. **ปัญหาสถาปัตยกรรมการดึงข้อมูล (Double Full-Dataset Fetching)**
   - `DashboardShell` (`components/layout/dashboard-shell.tsx`) เรียก `getNotifications()` ซึ่งเรียก `repo.getFullDataset()` (โหลดครบ 10 ตารางและ `3,840` status rows) ใน **ทุกการเปลี่ยนหน้า** ซ้ำซ้อนกับการเรียก `getFullDataset()` ของตัว Page Component เอง

---

## Section 2: Existing Application Audit

การตรวจสอบโครงสร้างจริงของแต่ละโมดูลใน `app/`, `components/` และ `lib/`:

| พื้นที่ / Route | ไฟล์หลักที่ตรวจสอบ | สถานะปัจจุบัน | ปัญหาที่พบจริงใน Codebase |
|---|---|---|---|
| **Layout & Shell** | `app/(dashboard)/layout.tsx`<br>`components/layout/dashboard-shell.tsx`<br>`components/layout/app-sidebar.tsx`<br>`components/layout/app-header.tsx`<br>`components/layout/server-selector.tsx` | Collapsible Sidebar 9 เมนูหลัก + Nested Submenus + Top Header + Global Server Selector | - **Double Server Selector**: `ServerSelector` ปรากฏทั้งใน Sidebar Header และ Top Header<br>- **Cookie Scope Persistence**: `wsus_selected_server` ทำให้ทุกหน้าแอบกรองเหลือ Server เดียวเมื่อกดเลือกหรือกด `Focus`<br>- **Nested Sidebar Bloat**: 9 เมนู + 11 sub-links (รวม 20 ลิงก์) แยกรายชื่อ Server เป็นเมนูย่อย<br>- **Header Clutter**: มี Badge `Updated ...`, ปุ่ม Refresh, Global Search, Notifications, Theme Toggle และ Fake Profile Menu (`SecOps Admin`)<br>- **Performance**: `DashboardShell` โหลด `getFullDataset()` ทุก Navigation เพื่อสร้าง Notification 10 รายการ |
| **Dashboard Overview (`/`)** | `app/(dashboard)/page.tsx`<br>`components/dashboard/kpi-grid.tsx`<br>`components/dashboard/monitoring-charts.tsx`<br>`components/dashboard/server-health-overview.tsx` | PageHeader + 8 KPI Cards + 6 Recharts Panels + Server Health Table + Recent Activity | - **ขาด Critical Issues Banner** ด้านบนสุด<br>- **8 KPI เท่ากันหมด**: `Total WSUS Servers` (`5`) และ `Total Approved Updates` (`214` ซึ่งเป็นตัวเลขซ้ำ) แย่งพื้นที่ KPI สำคัญอย่าง Compliance และ Failures<br>- **Sparkline ปลอม**: `total-servers` พล็อตเส้นตรง `[5,5,...]`; `approved-updates` ใช้ `installedUpdates / 20`<br>- **กราฟเยอะเกินความจำเป็น (6 กราฟ)**: `Patch Deployment Progress` (9 แท่งซ้อน) และ `Server Synchronization History` ซ้ำกับ `/compliance` และ `/synchronization`<br>- **Local vs Global Filter ซ้อนกัน**: ใน `ServerHealthOverview` มี `focusedServerId` Dropdown และปุ่ม `Focus` ที่เปลี่ยน Cookie ระดับ Global<br>- **Duplicate Nav Buttons**: PageHeader มีปุ่ม `Sync Monitor` และ `Generate Report` ซ้ำกับ Sidebar |
| **WSUS Servers (`/servers`, `/servers/[id]`)** | `components/servers/servers-client.tsx`<br>`components/servers/server-form-dialog.tsx`<br>`components/servers/server-detail-client.tsx` | Data Table + 4 Summary Cards + Add/Edit Dialog + Delete AlertDialog + Test Connection + Sync + Switch | - **Admin Console Mindset**: มี CRUD เต็มรูปแบบ (`POST/PATCH/DELETE /api/servers`), Toggle Switch, Test Connection, Trigger Sync ในพื้นที่หลักของ Monitoring<br>- **หน้าซ้ำซ้อน**: `/servers/[id]` แสดง `Managed Clients`, `Sync History`, `Activity Logs` ซึ่งซ้ำกับ `/clients`, `/synchronization` และ `/activity-logs`<br>- **Row Action Overload**: แต่ละแถวมี 5 ปุ่ม/ไอคอน (`Wifi`, `RefreshCw`, `Pencil`, `Trash2`, `View`) |
| **Client Management (`/clients`, `/clients/[id]`)** | `components/clients/clients-client.tsx`<br>`components/clients/client-detail-client.tsx` | 4 Summary Cards + 7-Control Filter Bar + TanStack Table + Detail Tabs | - **Filter Bar แน่นเกินไป**: Search + 5 Select + ปุ่ม `Reboot Pending` อยู่ระนาบเดียว<br>- **ไม่มี Row Click**: ต้องเลื่อนไปกดปุ่ม `Inspect` ด้านขวาสุดของแถว<br>- **Column รวมค่าแบบย่อ**: `Updates (Inst / Miss / Fail)` ใช้เลขคั่น `/` (`14 / 3 / 1`) ยากต่อการ Sort และ Scan<br>- **ข้อดีที่ควรเก็บ**: หน้า `/clients/[id]` แบ่ง Tab `Missing`, `Failed`, `Installed`, `History` ชัดเจนและมี Error Code |
| **Update Management (`/updates`, `/updates/[id]`)** | `components/updates/updates-client.tsx`<br>`components/updates/update-detail-client.tsx` | 4 Summary Cards + 7-Control Filter Bar + Approve/Decline Actions + Detail Chart & Targets | - **ไม่ Aggregate ข้าม Server**: 1 KB แสดงซ้ำสูงสุด 5 แถว (เช่น `KB5048685` ซ้ำ 5 ครั้งตามจำนวน Server) ทำให้เห็นภาพรวม Deployment ระดับองค์กรไม่ได้<br>- **มีปุ่ม Write Action**: ปุ่ม `Approve` (✓) และ `Decline` (✗) บนทุกแถวเป็นการบริหาร WSUS ไม่ใช่ Monitoring<br>- **7-Control Filter Bar**: อัด Dropdown 5 ตัว + Toggle + Search ใน Toolbar เดียว |
| **Compliance (`/compliance`)** | `components/compliance/compliance-client.tsx` | 7 Top Cards (`xl:grid-cols-7`) + Trend Chart + 4 Breakdown Tabs + Client Table | - **7 Cards บีบอัด**: การ์ด 7 ใบต่อแถวบนจอ `xl` มีความกว้างจำกัด อ่านป้ายกำกับยาก<br>- **ตารางซ้ำซ้อน**: ตาราง `Client Compliance` ด้านล่างแสดงคอลัมน์เกือบเหมือน `/clients` ทั้งหมด<br>- **ตัวเลขขัดแย้ง**: `Overall Compliance = 67.7%` แต่ `Non-Compliant Hosts = 112/160` (`70%` ของ Fleet ไม่ผ่านเกณฑ์) |
| **Synchronization (`/synchronization`)** | `components/synchronization/synchronization-client.tsx` | 5 Summary Cards + 5 Per-Server Sync Cards + Timeline + History Table + Error Dialog | - **ซ้ำซ้อนกับ 3 หน้า**: การ์ด Server ซ้ำกับ `/servers`, Timeline ซ้ำกับ `/activity-logs`, Trigger Sync เป็น Write Action<br>- **Card Proliferation**: แสดงทั้ง Summary Cards 5 ใบ + Server Sync Cards 5 ใบ + Timeline Card + DataTable บนหน้าเดียว ยาวมาก |
| **Reports & Analytics (`/reports`)** | `components/reports/reports-client.tsx`<br>`app/api/reports/preview/route.ts`<br>`app/api/reports/export/route.ts` | 7 Report Templates + 5 Filter Controls + Summary Cards + Chart + Table + CSV/XLSX/Print | - **ซ้ำซ้อนกับข้อมูลที่มีอยู่แล้ว**: รายงาน 6 จาก 7 ตัวเป็นมุมมองย่อยของ `/clients`, `/updates`, `/compliance`, `/servers`<br>- **ตัวกรองวันที่และ Group สับสน**: `fromDate/toDate` ใช้กรอง `lastStatusReportAt` หรือ `releaseDate` ตามแต่ Switch case โดยไม่มีคำอธิบายชัดเจน และ `wsus-server-health` / `update-compliance` ใช้ค่าเฉลี่ย % แบบไม่ถ่วงน้ำหนัก |
| **Activity Logs (`/activity-logs`)** | `components/activity-logs/activity-logs-client.tsx` | 4 Summary Cards + 5 Filter Controls + Audit Table + Detail Dialog | - แยกออกมาจาก Synchronization ทั้งที่ 3 ใน 8 Event Types (`sync_started`, `sync_completed`, `sync_failed`) และ `server_connected/disconnected` เป็นบริบทเดียวกับ Server/Sync Health<br>- `logs.ts` query จำกัด `take: 250` ใน Prisma แต่ Mock คืนทั้งหมด |
| **Settings (`/settings`)** | `components/settings/settings-client.tsx` | 5 Tabs (`General`, `Monitoring`, `Notifications`, `WSUS Integration`, `Demo Dataset`) | - โครงสร้าง Tab ดีและแยกจาก Monitoring ชัดเจน แต่ขาด **WSUS Data Sources Management** (ซึ่งตอนนี้ไปอยู่ที่ `/servers`) และปุ่ม `Reset Demo Data` อยู่ในหน้า Settings ปกติโดยทำงานจริงทั้งในโหมด Prisma และ Mock |
| **Data & Theme Layer** | `lib/services/wsus-service.ts`<br>`lib/mock/dataset.ts`<br>`prisma/schema.prisma`<br>`app/globals.css` | Prisma 7 `@prisma/adapter-pg`, Deterministic Mock Dataset, Tailwind v4 CSS Variables | - Light/Dark tokens ใน `globals.css` และ `ThemeProvider` (`disableTransitionOnChange`) ทำไว้เป็นระบบ ไม่มี Radix UI<br>- `wsus-service.ts` ยาวถึง **1,708 บรรทัด** รวม Logic คำนวณทุกหน้า, รายงาน 7 ชนิด และการ Aggregate ไว้ในไฟล์เดียว<br>- Mock Dataset ตั้งค่า `not_approved` updates เป็นสถานะ `needed`/`pending` และสุ่มความล้มเหลวสูงจนทำให้ทุก Server ได้สถานะ `non_compliant` หรือ `critical` (ไม่มี Server ใดผ่าน `90%` SLA เลย) |

---

## Section 3: UX Problems

1. **Global Server Selector แบบซ่อนบริบท (Critical)**  
   - **ตำแหน่ง:** `components/layout/server-selector.tsx`, `lib/server/selected-server.ts`  
   - **ผลกระทบ:** ผู้ดูแลระบบอาจเคยคลิก `Focus` บน Server หนึ่งหรือเลือกใน Header แล้วลืม ทำให้เมื่อเปิดหน้า Dashboard, Clients หรือ Updates เห็นข้อมูลเพียง 1 Site โดยคิดว่าเป็นภาพรวมทั้งหมดขององค์กร ขัดกับหลักการ *"One Central Dashboard, All WSUS Servers"*
2. **หน้าแรกไม่ตอบโจทย์ First Screen Principle (Critical)**  
   - **ตำแหน่ง:** `app/(dashboard)/page.tsx`, `components/dashboard/kpi-grid.tsx`, `components/dashboard/monitoring-charts.tsx`  
   - **ผลกระทบ:** เมื่อเกิดเหตุ Patch ล้มเหลวหรือ Sync ขาดตอน (`PT3-WSUS01` failed sync, Compliance `40.7%`) ผู้ดูแลระบบต้องเลื่อนหน้าจอผ่าน KPI 8 ใบ และกราฟ 6 กล่องก่อนจึงจะเห็นชื่อ Server ที่มีปัญหา ไม่สามารถทำ Triage ภายใน 5 วินาทีแรกได้
3. **ความไม่สอดคล้องของตัวเลขและความน่าเชื่อถือของข้อมูล (Critical)**  
   - **ตำแหน่ง:** `lib/services/wsus-service.ts` (`getDashboardOverview`, `getComplianceOverview`, `computeUpdateSummaries`, `getReportData`)  
   - **ผลกระทบ:** ผู้ใช้เห็น `Approved Updates = 214` แต่จริง ๆ มีเพียง `55` KBs; เห็น `Overall Compliance = 67.7%` ในขณะที่หน้าถัดไปบอก `112/160` เครื่อง (`70%`) ไม่ผ่าน Compliance; เห็น `Pending Updates = 654 (423 needed / 62 reboot)` ที่บวกกันไม่ตรงยอดรวม ทำให้สูญเสียความไว้วางใจในระบบ Monitoring
4. **ความหนาแน่นของ Filter และปุ่ม Action ที่เกินความจำเป็น (High)**  
   - **ตำแหน่ง:** `clients-client.tsx`, `updates-client.tsx`, `servers-client.tsx`, `reports-client.tsx`  
   - **ผลกระทบ:** Toolbar ที่มี Filter 6–7 ช่องบน Desktop จะพับซ้อนหลายบรรทัดบน Tablet (`768px–1024px`) และปุ่ม Edit/Delete/Approve/Decline/Sync ปะปนกับปุ่มดูรายละเอียด ทำให้เสี่ยงต่อการกดพลาด (Accidental Mutation) ในระบบที่ควรเน้น Read-only Monitoring
5. **การแยกตาราง Update ตาม Server ทำให้ประเมิน Patch Impact ไม่ได้ (High)**  
   - **ตำแหน่ง:** `components/updates/updates-client.tsx`, `computeUpdateSummaries()`  
   - **ผลกระทบ:** หากต้องการตอบคำถาม *"KB5048685 ติดตั้งไปแล้วกี่เครื่องจากทั้งองค์กร และติดปัญหาที่ Site ไหนบ้าง?"* ผู้ใช้ต้องบวกเลขจาก 5 แถวด้วยตนเองและคลิกดูทีละ Server
6. **Card Fatigue และการทำซ้ำเนื้อหาระหว่างหน้า (Medium)**  
   - **ตำแหน่ง:** `/compliance` (`xl:grid-cols-7` + ตาราง Client), `/synchronization` (Summary + Per-Server Cards + Timeline + Table), `/servers` (4 Summary Cards), `/clients` (4 Summary Cards), `/updates` (4 Summary Cards)  
   - **ผลกระทบ:** แทบทุกหน้าเริ่มด้วย 4–7 การ์ดสถิติ ตามด้วยตาราง ทำให้การเปลี่ยนหน้าให้ความรู้สึกซ้ำซากและกินพื้นที่แนวตั้งโดยไม่เพิ่ม Insight ใหม่
7. **Table Usability และ Drill-down Friction (Medium)**  
   - **ตำแหน่ง:** `components/shared/data-table.tsx` และทุกตารางหลัก  
   - **ผลกระทบ:** หน้าหลักไม่ได้ส่ง `onRowClick` ให้ `DataTable` ผู้ใช้ต้องเล็งคลิกปุ่ม `Details`/`Inspect`/`View` ที่ขอบขวา และคอลัมน์แบบ `14 / 3 / 1` ไม่สามารถเรียงลำดับตามจำนวน Missing หรือ Failed แยกกันได้
8. **Chrome ตกแต่งและฟังก์ชันหลอกตา (Medium)**  
   - **ตำแหน่ง:** `kpi-card.tsx` (sparklines แบบคงที่/สังเคราะห์), `app-header.tsx` (`SecOps Admin` Profile dropdown ที่ไม่มี Auth จริง, ปุ่ม Refresh ที่ซ้ำกับ Browser/Polling), `page.tsx` (`PageHeader` actions ที่ซ้ำกับ Sidebar)

---

## Section 4: Redundant Features

| ฟีเจอร์ / องค์ประกอบ | ตำแหน่งปัจจุบัน | การตัดสินใจ | เหตุผลประกอบตามหลัก Central Monitoring |
|---|---|---|---|
| **Global Server Selector (Sidebar + Header + Cookie)** | `server-selector.tsx`, `selected-server.ts`, `/api/context/server` | **Remove** | ขัดหลักการ *"ห้ามบังคับเลือก Server ก่อนดูข้อมูล"* และทำให้ติด Scope เดียวโดยไม่ตั้งใจ เปลี่ยนเป็น **Optional Site/Server Filter** ในหน้าตาราง/Compliance เท่านั้น |
| **หน้า `/servers` และ `/servers/[id]` (Standalone Admin Console)** | `app/(dashboard)/servers/**` | **Merge / Redesign** | ย้ายส่วน **Health Read-only** มาอยู่ในตาราง `Site & Server Health` บน Overview + Detail Drawer และย้าย **CRUD / Test Connection** ไปอยู่ใน `Settings -> WSUS Data Sources` |
| **หน้า `/synchronization` (แยกหน้าต่างหาก)** | `app/(dashboard)/synchronization/page.tsx` | **Merge** | รวมเข้ากับ `/activity-logs` เป็นหน้าเดียวคือ **Activity & Sync (`/activity`)** เพราะ Sync Status, Sync Errors และ Connection Events คือ Telemetry ชุดเดียวกัน |
| **หน้า `/reports` (Standalone 7-Report Page)** | `app/(dashboard)/reports/page.tsx` | **Merge / Redesign** | 6 ใน 7 รายงานซ้ำกับหน้า Clients/Updates/Compliance/Servers ให้เปลี่ยนเป็น **Contextual Export (CSV / Excel / Print)** บนแต่ละหน้าแทน หรือใช้ Export Drawer |
| **ตาราง Client Compliance ใน `/compliance`** | `compliance-client.tsx` (DataTable ด้านล่าง) | **Remove** | ซ้ำซ้อนกับหน้า `/clients` ทั้งหมด ให้ใช้ลิงก์ Drill-down ไปยัง `/clients?compliance=non_compliant` แทน |
| **Dashboard KPI #1 (`Total WSUS Servers`) & #5 (`Approved Updates`)** | `kpi-grid.tsx`, `wsus-service.ts` | **Remove** | จำนวน Server (`5`) แสดงอยู่ในตาราง Server Health อยู่แล้ว ส่วน `Approved Updates = 214` เป็นการนับซ้ำข้าม Server และไม่ช่วยตัดสินใจเรื่องความเสี่ยงด้านแพตช์ |
| **Dashboard Decorative Sparklines** | `kpi-card.tsx`, `wsus-service.ts` | **Remove** | Sparkline บน `Total Servers` (เส้นตรง) และ `Approved Updates` (`installed/20`) ไม่มีค่าทางวิเคราะห์ ใช้ Trend Delta เป็นตัวเลข/Badge ที่ชัดเจนแทน |
| **Dashboard Charts #4 (`Patch Deployment by Classification`) & #6 (`Sync History Stacked Bar`)** | `monitoring-charts.tsx` | **Remove / Move** | ย้าย Classification breakdown ไปไว้ที่หน้า `/compliance` (ซึ่งมีอยู่แล้ว) และย้าย Sync History ไปไว้ที่หน้า `/activity` เพื่อลด Dashboard จาก 6 กราฟเหลือ **4 กราฟหลัก** |
| **ปุ่ม `Focus` ใน `ServerHealthOverview`** | `server-health-overview.tsx` | **Remove** | เกิดจากการออกแบบให้สลับ Global Context; เปลี่ยนเป็นคลิกแถวเพื่อเปิด Drawer หรือกรอง `/clients?server=...` |
| **ปุ่ม `Approve` / `Decline` ใน `/updates` และ `/updates/[id]`** | `updates-client.tsx`, `update-detail-client.tsx` | **Remove (หรือซ่อนเฉพาะ Admin Mode)** | ระบบนี้คือ Central Monitoring System ไม่ใช่ WSUS Administration Console เพื่อป้องกันการสั่งอนุมัติแพตช์โดยไม่ได้ตั้งใจ |
| **ปุ่ม `Sync Now` ใน Dashboard/Sync/Server Views** | `servers-client.tsx`, `synchronization-client.tsx` | **Move to Settings** | ย้ายไปไว้เฉพาะใน `Settings -> WSUS Data Sources` (Test Connection / Manual Ingestion) |
| **Sidebar Nested Submenus (Server list, Filtered links)** | `app-sidebar.tsx` | **Remove** | ลดความซับซ้อนจาก 20 ลิงก์เหลือ **6 เมนูหลักแบบแบน (Flat Navigation)** และใช้ Filter Chip ภายในหน้าแทน |
| **Header User Profile Menu (`SecOps Admin`)** | `app-header.tsx` | **Remove** | ระบบไม่มี Authentication; เมนูโปรไฟล์และลิงก์ซ้ำ (`/servers`, `/activity-logs`, `/settings`) เป็น Chrome ที่ไม่จำเป็น |
| **PageHeader Action Buttons (`Sync Monitor`, `Generate Report`)** | `app/(dashboard)/page.tsx` | **Remove** | ซ้ำซ้อนกับการกดเมนูจาก Sidebar |
| **Global Search (`Ctrl+K`), Alerts Bell, Theme Toggle, Single Refresh** | `app-header.tsx` | **Keep (Redesign)** | มีประโยชน์จริงต่อการค้นหาและ Triage จากส่วนกลาง เพียงปรับ Global Search ให้ค้นหาแบบ Deduplicated KB และเหลือปุ่ม Refresh + Timestamp เพียงชุดเดียว |

---

## Section 5: Proposed Information Architecture

ปรับโครงสร้างจาก **9 Routes (20 Links)** ให้เหลือ **6 Core Monitoring Routes** แบบเรียบง่าย ชัดเจน และไม่มีโครงสร้างแยกตาม Server:

| ลำดับ | เมนู / Route | หน้าที่หลัก (Scope) | ความสามารถหลัก |
|---|---|---|---|
| 1 | **Overview (`/`)** | Central Monitoring Dashboard (ทุก WSUS Server รวมกัน) | Critical Issues Triage Banner, 6 Core Fleet KPIs, 4 Trend/Status Charts, Unified Site & WSUS Server Health Table (Read-only + Row Drill-down) |
| 2 | **Clients (`/clients`, `/clients/[id]`)** | Unified Endpoint Inventory (ทุก Site/Server) | ค้นหาชื่อ/IP, กรองตาม Site/Server (Optional), OS, Group, Reporting Status, Compliance Level, Reboot Pending; Row-click เพื่อดู Missing/Failed/Installed Updates |
| 3 | **Updates (`/updates`, `/updates/[kbNumber]`)** | Deduplicated Fleet Patch Catalog | รวมข้อมูลตาม `KB Number` จากทุก WSUS Server (1 แถวต่อ 1 KB) แสดง Required/Installed/Failed รวมทั้งองค์กร พร้อม Drill-down ดูสถานะแยกตาม Site และรายชื่อเครื่องที่มีปัญหา |
| 4 | **Compliance (`/compliance`)** | Enterprise Compliance Analytics | Overall/Security/Critical Compliance, Breakdown ตาม **Site/Server**, **Operating System**, **Computer Group**, และ **Classification** พร้อมปุ่มลัดไปยัง Non-Compliant Clients |
| 5 | **Activity & Sync (`/activity`)** | Operational Health & Audit Hub | รวม 2 Tabs ในหน้าเดียว: (1) **Sync & Server Health** (สถานะล่าสุดของแต่ละ WSUS Server, Sync Timeline, Error Diagnostics) และ (2) **Monitoring Events** (Audit Log 8 ประเภท) |
| 6 | **Settings (`/settings`)** | Isolated System Configuration | แยกส่วน Admin/Config ออกจาก Monitoring: **WSUS Data Sources** (Add/Edit/Remove/Test Connection/Enable), Compliance SLA Thresholds, Refresh Interval, Demo Mode / DB Health |

### เปรียบเทียบ Top Header ก่อนและหลังปรับปรุง
- **ปัจจุบัน (8 ชิ้น):** `SidebarTrigger` + `Breadcrumb` + `Global ServerSelector` + `Search` + `Updated Timestamp` + `Refresh` + `Notifications` + `Theme Toggle` + `User Profile`
- **ที่เสนอ (5 ชิ้น):** `SidebarTrigger` + `Page Title / Breadcrumb` + `Global Search (Ctrl+K)` + `Alerts Bell` + `Refresh & Last Synced` + `Theme Toggle` *(ตัด ServerSelector และ User Profile ออก)*

---

## Section 6: Proposed Dashboard Layout

ออกแบบหน้าแรก (`/`) ตาม **First Screen Principle** และ **Information Hierarchy 7 ระดับ** เพื่อให้ผู้ดูแลระบบตอบคำถามทั้ง 7 ข้อได้ภายในหน้าจอแรก (`1440×900`) โดยไม่ต้องสลับ Server:

```text
+---------------------------------------------------------------------------------------------------+
| [Sidebar] | Overview                                    [Search Ctrl+K] [Bell 3] [Refresh 2m] [Sun]|
+---------------------------------------------------------------------------------------------------+
| BAND 1: Critical Issues Banner (แสดงเฉพาะเมื่อมีเหตุผิดปกติ - Triage Priority #1)                   |
| [!] Action Required: PT3-WSUS01 sync failed (18h ago) · 112 Non-Compliant Clients                 |
|     171 Missing Security Updates · 186 Failed Installations          [View Failures ->] [Sync ->] |
+---------------------------------------------------------------------------------------------------+
| BAND 2: Core Fleet KPI Strip (6 Metrics, 1 แถวบน Desktop, ไม่มี Sparkline ตกแต่ง)                  |
| [Total & Reporting]  [Not Reporting]   [Overall Compliance] [Missing Security] [Failed] [Reboots] |
|   128 / 160 (80.0%)     32 (20.0%)        67.7% (vs 90%)       171 patches       186       40     |
|   32 offline/stale     5 never / 16 err   Client SLA: 5.0%     Critical: 83.4%   16 hosts  pending|
+---------------------------------------------------------------------------------------------------+
| BAND 3: Primary Analytical Charts (2x2 Grid - 4 กราฟหลักที่มีประโยชน์ต่อการตัดสินใจ)                |
| +---------------------------------------------+ +-----------------------------------------------+ |
| | 1. Client Reporting Trend (14d AreaChart)   | | 2. Patch Compliance Trend (14d vs 90% Target) | |
| +---------------------------------------------+ +-----------------------------------------------+ |
| +---------------------------------------------+ +-----------------------------------------------+ |
| | 3. Update Installation Status (Stacked Bar) | | 4. Failed Updates Trend (14d AreaChart)       | |
| +---------------------------------------------+ +-----------------------------------------------+ |
+---------------------------------------------------------------------------------------------------+
| BAND 4: Unified Site & WSUS Server Health (Read-Only Table, Row Click -> Drill-down Drawer)       |
| Site | Server     | Status    | Last Sync       | Clients | Reporting | Missing Sec | Failed | Comp|
| PT1  | PT1-WSUS01 | Connected | Succeeded (2h)  |      42 | 35 (83%)  |          38 |     30 | 78% |
| PT2  | PT2-WSUS01 | Connected | Succeeded (4h)  |      34 | 29 (85%)  |          41 |     30 | 71% |
| PT3  | PT3-WSUS01 | Degraded  | Failed (18h)    |      30 | 18 (60%)  |          54 |     78 | 41% |
| PTS  | PTS-WSUS01 | Connected | Warning (3h)    |      28 | 26 (93%)  |          21 |     31 | 73% |
| PTW  | PTW-WSUS01 | Connected | Succeeded (6h)  |      26 | 20 (77%)  |          17 |     17 | 73% |
+---------------------------------------------------------------------------------------------------+
```

### คำตอบต่อคำถาม 7 ข้อบนหน้าจอแรก (First Screen Verification)
1. **WSUS โดยรวมปกติหรือไม่?** -> เห็นทันทีจาก Band 1 Alert Banner + คอลัมน์ Status ใน Band 4 (`PT3-WSUS01 Degraded`)
2. **มี Client กี่เครื่องที่ไม่รายงาน?** -> Band 2 Card #2 (`32` เครื่อง / `20.0%`)
3. **มี Client กี่เครื่องที่ไม่ผ่าน Compliance?** -> Band 1 Banner (`112` เครื่อง) + Band 2 Card #3 (`Overall Compliance` & `Client SLA`)
4. **มี Patch ติดตั้งล้มเหลวกี่รายการ?** -> Band 2 Card #5 (`186` failed across `16` hosts) + Band 3 Chart #4
5. **มี Security Updates ขาดอยู่เท่าไร?** -> Band 2 Card #4 (`171` missing security patches)
6. **มี Server หรือ Sync ผิดปกติหรือไม่?** -> Band 1 (`PT3-WSUS01 sync failed`) + Band 4
7. **เรื่องใดต้องทำก่อน?** -> Band 1 จัดลำดับความรุนแรงพร้อมลิงก์ 1-Click ไปยัง Filtered Triage View ทันที

---

## Section 7: Data Aggregation Design

### 7.1 กฎการคำนวณ Global Metrics (จากข้อมูลต้นทางจริง ห้ามใช้ค่า Static หรือค่าเฉลี่ยของ %)

ให้สร้างโมดูลกลาง `lib/services/aggregation.ts` ที่มีสูตรมาตรฐานชัดเจนและใช้ร่วมกันทุกหน้าและทุก Export:

1. **Client Deduplication Policy (Canonical Client Identity)**
   - กำหนด `canonicalKey = computer.fqdn.trim().toLowerCase()` (หรือ `computerName` หากไม่มี FQDN)
   - กรณีเครื่องเดียวกันลงทะเบียนซ้ำมากกว่า 1 WSUS Server (เช่น ระหว่าง Migration จาก `PT1-WSUS01` ไป `PT2-WSUS01`) ระบบต้องเลือก **Record ที่มี `lastStatusReportAt` ล่าสุด** เป็นตัวแทนในการนับ Global Total, Reporting และ Compliance พร้อมเก็บ `sourceServerIds[]` และบันทึก Warning ใน Activity & Sync
2. **Eligible Clients & Reporting Rate**
   - `Total Clients` = จำนวน Canonical Clients ทั้งหมดใน Inventory
   - `Reporting Clients` = จำนวน Canonical Clients ที่ `clientStatus === "reporting"`
   - `Reporting Rate (%)` = `(Reporting Clients / Total Eligible Clients) × 100`
3. **Compliance Metrics (แยก 2 นิยามให้ชัดเจน ไม่ปะปนกัน)**
   - **Client Compliance Rate (Primary SLA Metric):**  
     `Compliant Clients / Total Eligible Clients × 100`  
     โดยที่ Client 1 เครื่องจะถือว่า `Compliant` เมื่อไม่มีแพตช์ระดับ Security/Critical ที่ `needed`/`failed` และ `complianceRate >= complianceTargetPercent`
   - **Patch Deployment Rate (Update Coverage Metric):**  
     `Σ Installed Required Updates / Σ Total Required Updates × 100`  
     *(หมายเหตุ: นับเฉพาะแพตช์ที่ `approvalStatus === "approved"` และ `!isSuperseded` เท่านั้น ห้ามนำ `not_approved` optional updates มานับเป็น missing/needed ใน Compliance SLA)*
   - **Global Site Aggregation:** คำนวณจากผลรวมดิบเสมอ (`Σ Compliant / Σ Eligible`) **ห้ามใช้** `servers.reduce((a, s) => a + s.complianceRate, 0) / servers.length` (แก้จุดบกพร่องใน `getReportData()` ด้วย)
4. **Pending vs Pending Reboot**
   - แยกนับให้ชัด: `Pending Installation = status in ["needed", "pending"]`, `Pending Reboot = computer.rebootRequired === true` (หรือ `installed_pending_reboot` นับแยกเป็น Sub-metric ของ Reboot โดยไม่นำเลขไปปะปนในสูตร Subtitle ที่บวกกันไม่ลงตัว)
5. **Failed Update Deduplication**
   - นับ `Failed Installations` โดย Deduplicate ตามคู่ `(canonicalClientId, kbNumber)` เพื่อให้ 1 เครื่องที่ล้มเหลวบน KB เดิมนับเป็น 1 เหตุการณ์ล้มเหลวที่ต้องแก้ไข
6. **Fleet-Wide KB Aggregation (สำหรับ `/updates`)**
   - Group ตาราง `Update` ตาม `kbNumber` ข้ามทุก WSUS Server เพื่อสร้าง `AggregatedUpdateSummary`:
     - `kbNumber`, `title`, `classification`, `releaseDate`, `isSuperseded`
     - `serversCount` (จำนวน WSUS Server ที่มี KB นี้)
     - `approvalConsensus`: `"All Approved"` | `"Partial"` | `"Not Approved"` | `"Declined"`
     - `perServerBreakdown`: สถานะแยกแต่ละ Server เพื่อแสดงในหน้า Drill-down (`/updates/[kbNumber]`)
     - `requiredCount`, `installedCount`, `failedCount`, `notApplicableCount` (คำนวณจาก Deduplicated Client Statuses)

### 7.2 การปรับปรุง Mock Dataset และ Query Architecture
- **ปรับ Calibration ใน `lib/mock/dataset.ts`:** แยก `not_approved` (เช่น Feature Packs / Preview Updates) ออกจากการคำนวณ `needed` ใน Compliance SLA และปรับ Bias ให้ Site ปกติ (`PT1-WSUS01`, `PTW-WSUS01`) มี Compliance ระดับ `90%–96%` ขณะที่ `PT3-WSUS01` อยู่ที่ `~75%–82%` เพื่อสะท้อนสถานการณ์จริงใน Enterprise
- **แก้ไข Over-fetching:** แทนที่การเรียก `repo.getFullDataset()` ใน `DashboardShell` ด้วยฟังก์ชันเบา `getHeaderAlertSummary()` ที่ query เฉพาะ Server health + Sync errors + Reboot count (หรือใช้ `React.cache` แชร์การโหลดข้อมูลใน Request เดียวกัน)

---

## Section 8: Component Refactoring Plan

| Action | ไฟล์ / Component | รายละเอียดการดำเนินการ |
|---|---|---|
| **Reuse** | `components/ui/*` (Base UI), `components/providers/theme-provider.tsx`, `components/shared/status-badge.tsx`, `lib/db/prisma.ts`, `lib/format.ts` | คงไว้ตามมาตรฐาน `@base-ui/react` และ `@prisma/adapter-pg` เดิม |
| **Refactor** | `components/layout/app-sidebar.tsx` | ลดเหลือ 6 Flat Links, ลบ Nested Server Submenus และลบ `ServerSelector` |
| **Refactor** | `components/layout/app-header.tsx` | ลบ `ServerSelector`, ลบ `User Profile Menu`, รวม Refresh + Timestamp เหลือจุดเดียว |
| **Refactor** | `components/shared/data-table.tsx` | เปิดใช้งาน `onRowClick` บนหน้าตารางหลักและรองรับ Filter Popover เพื่อลดความแน่นของ Toolbar |
| **Refactor** | `components/shared/kpi-card.tsx` | ลบ Mini Sparkline ที่ไม่จำเป็น ปรับให้กระชับและแสดง Primary Value + Comparisonชัดเจน |
| **Refactor** | `components/clients/clients-client.tsx` | ลด Filter Bar เหลือ 4 ตัวหลัก + `More Filters` Popover; แยกคอลัมน์ `Missing` และ `Failed` ออกจากกันให้ Sort ได้; เพิ่ม Row Click |
| **Refactor** | `components/updates/updates-client.tsx` | แสดง 1 แถวต่อ 1 KB (Aggregated ข้าม Server), แสดง Approval Consensus Badge (Read-only), เพิ่ม Row Click ไปยัง `/updates/[kbNumber]` |
| **Refactor** | `components/compliance/compliance-client.tsx` | ลด Top Strip จาก 7 Cards เหลือ 4 Stat Cards + Breakdown Tabs + ลิงก์ Drill-down แทน Client Table ซ้ำ |
| **Refactor** | `components/settings/settings-client.tsx` | เพิ่ม Tab `WSUS Data Sources` (ย้ายมาจาก `/servers`), คง Monitoring Thresholds & Refresh Interval |
| **Refactor** | `lib/services/wsus-service.ts`, `lib/mock/dataset.ts` | แยก Business Logic ออกเป็นโมดูลย่อย (`aggregation.ts`, `dashboard-service.ts`, `export-service.ts`) และแก้สูตรคำนวณทุกจุด |
| **Merge** | `synchronization-client.tsx` + `activity-logs-client.tsx` -> `components/activity/activity-sync-client.tsx` | รวม Sync History, Server Connection Status และ Activity Logs ไว้ใน `/activity` |
| **Merge** | `servers-client.tsx` + `server-form-dialog.tsx` -> `components/settings/wsus-sources-tab.tsx` | ย้ายการจัดการ WSUS Data Sources (CRUD / Test Connection) เข้าไปใน Settings |
| **Merge** | `reports-client.tsx` -> `components/shared/export-menu.tsx` | เปลี่ยนเป็น Contextual CSV / Excel / Print Button Toolbar บนแต่ละหน้า Monitoring |
| **Remove** | `components/layout/server-selector.tsx`, `lib/server/selected-server.ts`, `app/api/context/server/route.ts` | ยกเลิก Global Server Context Switcher และ Cookie |
| **Remove** | `app/(dashboard)/servers/**`, `app/(dashboard)/synchronization/page.tsx`, `app/(dashboard)/reports/page.tsx` | ยกเลิก Route ที่ซ้ำซ้อนหลัง Merge เรียบร้อยแล้ว |
| **Create New** | `components/dashboard/critical-issues-banner.tsx` | Triage Banner บนสุดของ Overview แสดงเหตุเร่งด่วนพร้อมลิงก์ 1-Click |
| **Create New** | `components/dashboard/site-health-table.tsx` + `components/shared/detail-drawer.tsx` | ตาราง Site/Server Health แบบ Read-only พร้อม Side Drawer ดูรายละเอียด Server/Sync โดยไม่ต้องเปลี่ยนหน้า |

---

## Section 9: Implementation Roadmap

| Phase | ลำดับความสำคัญ | ขอบเขตงานหลัก | เกณฑ์ส่งมอบ |
|---|---|---|---|
| **Phase 1: Data Aggregation & Read-Only Core** | **P0 (Critical)** | สร้าง `aggregation.ts`, แก้ KB Deduplication, Client Deduplication, Weighted Compliance, Fix `getReportData()` averages, ปรับ Calibration Mock Dataset, ลบ Double `getFullDataset()` ใน Shell | ตัวเลขตรงกัน 100% ทุกหน้า และคำนวณจากต้นทางจริง |
| **Phase 2: Information Architecture & Navigation** | **P0 (Critical)** | ลบ Global `ServerSelector` + Cookie, ปรับ Sidebar เหลือ 6 Flat Routes, ลดความรกใน `AppHeader` | Sidebar เหลือ 6 เมนู, Header เหลือ 5 Controls |
| **Phase 3: Central Overview Dashboard Redesign** | **P0 (Critical)** | สร้าง `CriticalIssuesBanner`, 6 Core Fleet KPIs, 4 Charts (2×2), และ `SiteHealthTable` + Server Detail Drawer | ตอบ 7 คำถาม First Screen ได้ใน 1440×900 |
| **Phase 4: Clients, Updates & Compliance Redesign** | **P1 (High)** | ปรับ `/updates` เป็น Deduplicated KB View + `/updates/[kb]`, ปรับ `/clients` เพิ่ม Row Click & Filter Popover, ลบ Client Table ซ้ำใน `/compliance` | ไม่มี KB ซ้ำข้าม Server, ไม่มีตารางซ้ำ |
| **Phase 5: Activity/Sync Merge, Settings Isolation & Contextual Export** | **P1 (High)** | รวม `/synchronization` + `/activity-logs` เป็น `/activity`, ย้าย Server CRUD ไป `Settings -> WSUS Data Sources`, เพิ่ม `ExportMenu` (CSV/XLSX/Print) บนหน้าข้อมูล | ลดจำนวนหน้าลงเหลือ 6 หน้าหลักครบถ้วน |
| **Phase 6: Visual Polish & Verification** | **P2 (Medium)** | ตรวจ Spacing, Typography, Tablet Responsive (`768px–1024px`), Light/Dark Mode, รัน `typecheck`, `lint`, `build` และ Browser Visual Check | ผ่าน Acceptance Criteria ทั้งหมด |

---

## Section 10: Acceptance Criteria

1. **First Screen & Centralization:**
   - เปิด `/` โดยไม่ต้องเลือก Server ต้องเห็นข้อมูลรวมของทั้ง **5 WSUS Servers (`160` Clients)** ทันที
   - ในหน้าจอขนาด `1440×900` ผู้ดูแลระบบต้องเห็นทั้ง Critical Issues Banner, Core KPIs และจุดเริ่มต้นของข้อมูลสำคัญโดยไม่ถูกบังคับให้เลื่อนผ่านกราฟ 6 กล่องก่อนจึงจะรู้ว่ามี Server ล้มเหลว
2. **Data Aggregation Accuracy:**
   - `/updates` ต้องแสดงผลแบบ Deduplicated KB (`75` KBs ไม่ใช่ `295` แถว) พร้อมแสดง Breakdown ราย Server ในหน้า/Drawer รายละเอียด
   - ค่า `Global Compliance` ต้องคำนวณแบบ Weighted จาก Client/Required counts จริง (ไม่ใช่ค่าเฉลี่ยของ %) และตัวเลขทุกหน้าต้องสอดคล้องกัน 100%
   - เปอร์เซ็นต์ใน KPI, Charts และ Exports ต้องตรงกับยอดในตารางต้นทาง
3. **Navigation & Action Discipline:**
   - Sidebar มีรายการหลักไม่เกิน **6 เมนู** และไม่มี Nested Server Submenus
   - ไม่มี Global `ServerSelector` บังคับทุกหน้า และไม่มีปุ่ม Refresh ซ้ำซ้อน
   - หน้า Monitoring (Overview, Clients, Updates, Compliance, Activity) ไม่มีปุ่ม Write/Admin (`Delete`, `Approve`, `Decline`, `Sync Now`) ปะปน; การจัดการ Data Sources อยู่ใน `/settings` เท่านั้น
4. **Usability & Visual Hygiene:**
   - แถบ Filter ของตารางหลักไม่ล้นจนเสียรูปบน Desktop และ Tablet
   - ทุกตารางรองรับ Row Click สำหรับ Drill-down และมีปุ่ม Export (CSV/XLSX/Print) ที่ทำงานได้จริง
   - รองรับ Light/Dark Mode ครบถ้วน และผ่าน `pnpm typecheck`, `pnpm lint`, `pnpm build` โดยไม่มี Errors
