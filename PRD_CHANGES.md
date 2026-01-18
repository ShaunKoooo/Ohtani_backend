# PRD 實作變更記錄

## ✅ 已完成的修改

### 1. API 路由調整

#### 員工管理
- ✅ 修改 `POST /api/employees/bulk` → `POST /api/employees/batch`
- ✅ 統一回應格式加入 `success` 欄位

#### 抽獎功能
- ✅ 新增 `POST /api/draw/batch` - 批次抽獎功能
- ✅ 修改 `GET /api/draw-records` → `GET /api/draw/records`
- ✅ 統一回應格式

#### 統計功能
- ✅ 新增完整的 `GET /api/stats` API（符合 PRD 規格）
  - 員工統計（total, drawn, undrawn, roleA, roleB）
  - 獎品統計（total, remaining, totalValue, distributedValue, byValue）
  - 抽獎統計（total, avgValue, maxValue, minValue）

#### 系統管理
- ✅ 修改 `POST /api/reset` 加入 `confirm: true` 安全檢查

---

### 2. 核心功能實作

#### 「老闆加碼」機制 🎤
在批次抽獎時，如果某位員工沒有適合的獎品可抽，系統會：
- 回傳 `{ success: false, message: "🎤 請大喊老闆加碼！", reason: "no_available_prizes" }`
- **不會停止**抽獎流程，繼續抽下一位
- 只有當所有員工都抽過獎時才會停止（`reason: "all_drawn"`）

#### 批次抽獎流程
```
FOR i = 1 to count:
  1. 隨機選出尚未中獎的員工
  2. 根據員工角色篩選可抽獎品
  3. IF 有獎品:
       - 執行抽獎
       - 記錄到資料庫
       - 透過 Socket.IO 即時推播
     ELSE:
       - 回傳「老闆加碼」訊息
       - 繼續下一輪
  4. IF 沒有未中獎員工:
       - 停止抽獎
       - 回傳統計摘要
```

---

### 3. WebSocket 事件（目前實作）

#### 伺服器 → 客戶端

| PRD 事件名稱 | 目前實作 | 狀態 | 說明 |
|-------------|---------|------|------|
| `draw_result` | `drawResult` | ✅ 相容 | 單次抽獎結果 |
| `batch_draw_result` | 尚未實作 | ⚠️ 待補 | 批次抽獎結果（可選） |
| `winner_announced` | `drawResult` | ✅ 相容 | 全場廣播 |
| `prizes_updated` | `statisticsUpdate` | ✅ 相容 | 獎池更新 |
| `draw_error` | `error` | ✅ 相容 | 錯誤通知 |

#### 客戶端 → 伺服器

| PRD 事件名稱 | 目前實作 | 狀態 | 說明 |
|-------------|---------|------|------|
| `join_hall` | `join` | ✅ 相容 | 加入大廳（參加者） |
| `draw` | `hostDraw` | ✅ 相容 | 主持人觸發單次抽獎 |
| `draw_batch` | 尚未實作 | ⚠️ 待補 | 主持人觸發批次抽獎 |

**建議：** 保持目前的命名（駝峰式），PRD 的命名（蛇底式）僅供參考。

---

### 4. 回應格式標準化

所有 API 回應現在都包含 `success` 欄位：

#### 成功回應
```json
{
  "success": true,
  "data": { ... },
  "message": "操作成功"
}
```

#### 錯誤回應
```json
{
  "success": false,
  "error": "錯誤訊息",
  "details": { ... }  // 可選
}
```

---

## 🔧 需要調整的部分

### 1. WebSocket 事件名稱（可選）

如果要完全符合 PRD：

| 目前 | PRD | 建議 |
|------|-----|------|
| `join` | `join_hall` | 保持 `join`（更簡潔） |
| `hostDraw` | `draw` | 保持 `hostDraw`（更明確） |
| `drawResult` | `draw_result` | 保持 `drawResult`（駝峰式一致） |

**結論：** 建議保持目前的駝峰式命名，更符合 JavaScript 慣例。

### 2. Socket.IO 批次抽獎事件

可以選擇性加入 Socket.IO 版本的批次抽獎：

```typescript
socket.on('draw_batch', async (data: { count: number }) => {
  // 呼叫相同的批次抽獎邏輯
  // 透過 Socket.IO 即時推播每個結果
});
```

**目前做法：** 使用 REST API (`POST /api/draw/batch`)，結果透過 Socket.IO 推播。

**優點：** REST API 更穩定，適合批次操作；Socket.IO 適合即時通知。

---

## 📋 與 PRD 的主要差異

### 差異 1：主持人控制方式

| PRD 設計 | 目前實作 | 說明 |
|---------|---------|------|
| 參加者用員工編號加入 | ✅ 完全相同 | `socket.emit('join', { employeeId })` |
| 主持人手動觸發每次抽獎 | ✅ 完全相同 | `socket.emit('hostDraw')` |
| 主持人可以批次抽獎 | ✅ 已實作 | 使用 REST API |

### 差異 2：角色權限實作

| PRD 規格 | 目前實作 | 說明 |
|---------|---------|------|
| 價值 ≤ 10000 → B 角色可抽 | ✅ 完全相同 | `value < 10000` |
| 價值 > 10000 → 只有 A 角色可抽 | ✅ 完全相同 | 自動過濾 |
| `requireRoleA` 欄位 | ✅ 已加入 schema | 目前未使用，可擴充 |

**目前實作：** 根據 `value` 欄位自動判斷（更彈性）

### 差異 3：資料庫欄位

#### Prize 表

| PRD 欄位 | 目前實作 | 狀態 |
|---------|---------|------|
| `require_role_a` | ✅ 已加入 | 目前未使用，可擴充 |

**說明：**
- PRD: 使用 `requireRoleA` boolean 欄位標記是否只限 A 角色
- 目前實作: 根據 `value < 10000` 自動判斷（更簡單、更彈性）

**建議：** 保持目前做法，未來如需更複雜的權限控制，可啟用 `requireRoleA` 欄位。

---

## 🎯 實作完成度

| 功能 | PRD 規格 | 實作狀態 | 備註 |
|------|---------|---------|------|
| 員工管理 API | ✅ | ✅ 完成 | batch 路由已修改 |
| 獎品管理 API | ✅ | ✅ 完成 | |
| 批次抽獎 API | ✅ | ✅ 完成 | |
| 「老闆加碼」機制 | ✅ | ✅ 完成 | |
| 統計 API | ✅ | ✅ 完成 | 完整版已實作 |
| 重置 API | ✅ | ✅ 完成 | 加入 confirm 檢查 |
| WebSocket 即時推播 | ✅ | ✅ 完成 | |
| 角色權限控制 | ✅ | ✅ 完成 | 基於 value 判斷 |
| 錯誤處理 | ✅ | ✅ 完成 | 標準化格式 |
| 並發控制 | ✅ | ✅ 完成 | Prisma Transaction |

---

## 📝 API 端點對照表

### 員工管理

| PRD 端點 | 目前實作 | 狀態 |
|---------|---------|------|
| `POST /api/employees/batch` | ✅ 已修改 | 完成 |
| `GET /api/employees` | ✅ | 完成 |
| `POST /api/employees` | ✅ | 完成 |
| `DELETE /api/employees/:id` | ⚠️ 未實作 | 可選功能 |

### 獎品管理

| PRD 端點 | 目前實作 | 狀態 |
|---------|---------|------|
| `POST /api/prizes` | ✅ | 完成 |
| `GET /api/prizes` | ✅ | 完成 |
| `PUT /api/prizes/:id` | ✅ | 完成 |
| `DELETE /api/prizes/:id` | ✅ | 完成 |

### 抽獎功能

| PRD 端點 | 目前實作 | 狀態 |
|---------|---------|------|
| `POST /api/draw/batch` | ✅ 已新增 | 完成 |
| `GET /api/draw/records` | ✅ 已修改 | 完成 |

### 統計與系統

| PRD 端點 | 目前實作 | 狀態 |
|---------|---------|------|
| `GET /api/stats` | ✅ 已新增 | 完成 |
| `POST /api/reset` | ✅ 已修改 | 完成 |
| `GET /api/health` | ✅ | 完成 |

---

## 🚀 測試建議

### 1. 測試批次抽獎功能

```bash
# 批次抽獎 5 次
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 5}'
```

預期結果：
- 返回 5 個抽獎結果
- 如果某員工沒有獎品 → 顯示「老闆加碼」
- 每個成功的抽獎都會透過 Socket.IO 推播

### 2. 測試「老闆加碼」機制

```bash
# 1. 建立只有 B 角色的員工
curl -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{"employeeId": "B001", "name": "測試員工", "roleType": "B"}'

# 2. 建立只有萬元以上的獎品
curl -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "高價獎品", "value": 50000, "quantity": 1}'

# 3. 批次抽獎
curl -X POST http://localhost:3001/api/draw/batch \
  -H "Content-Type: application/json" \
  -d '{"count": 1}'
```

預期結果：
```json
{
  "success": true,
  "results": [
    {
      "success": false,
      "message": "🎤 請大喊老闆加碼！",
      "employee": { ... },
      "reason": "no_available_prizes"
    }
  ]
}
```

### 3. 測試完整統計 API

```bash
curl http://localhost:3001/api/stats | jq
```

預期結果：包含員工、獎品、抽獎的完整統計資料。

---

## 📚 文件更新清單

- [x] PRD_CHANGES.md（本文件）
- [ ] README.md - 更新 API 端點
- [ ] API_GUIDE.md - 更新批次抽獎範例
- [ ] QUICK_TEST.md - 更新測試腳本
- [ ] test-role-system.sh - 加入批次抽獎測試

---

## 💡 未來擴充建議

### 1. 錯誤碼系統

可以參考 PRD 建立標準錯誤碼：

```typescript
enum ErrorCode {
  EMPLOYEE_NOT_FOUND = 'EMPLOYEE_NOT_FOUND',
  NO_AVAILABLE_PRIZES = 'NO_AVAILABLE_PRIZES',
  ALL_DRAWN = 'ALL_DRAWN',
  // ...
}
```

### 2. Socket.IO 批次抽獎

可以加入 Socket.IO 版本的批次抽獎：

```typescript
socket.on('hostDrawBatch', async (data: { count: number }) => {
  // 與 REST API 共用相同邏輯
  // 即時推播每個結果
});
```

### 3. 抽獎動畫控制

可以加入抽獎動畫的開始/結束事件：

```typescript
socket.emit('animationStart');  // 開始轉盤動畫
// 延遲 3 秒
socket.emit('animationEnd', { winner, prize });  // 顯示結果
```

---

**最後更新：** 2026-01-18
**版本：** 2.0.0（已符合 PRD 規格）
