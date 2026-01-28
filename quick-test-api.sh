#!/bin/bash

echo "🧪 快速測試 API"
echo ""

# 1. 健康檢查
echo "1. 健康檢查："
curl -s http://localhost:3001/health | jq
echo ""

# 2. 新增員工
echo "2. 新增員工："
curl -s -X POST http://localhost:3001/api/employees \
  -H "Content-Type: application/json" \
  -d '{"employeeId": "QUICK001", "name": "快速測試", "roleType": "A"}' | jq
echo ""

# 3. 查詢員工
echo "3. 查詢所有員工："
curl -s http://localhost:3001/api/employees | jq '.total'
echo ""

# 4. 新增獎品
echo "4. 新增獎品："
curl -s -X POST http://localhost:3001/api/prizes \
  -H "Content-Type: application/json" \
  -d '{"name": "測試獎品", "value": 1000, "quantity": 5}' | jq
echo ""

echo "✅ 如果以上都有回應，代表後端完全正常！"
echo "❌ 如果前端還是無法連線，問題在於："
echo "   1. 瀏覽器擴充功能擋住請求"
echo "   2. 前端的 API URL 設定錯誤"
echo "   3. CORS 政策問題"
