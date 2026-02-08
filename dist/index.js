import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { drawRandomPrize, getAvailableEmployees } from './services/drawService.js';
// 載入環境變數
dotenv.config();
// 建立 Express 應用程式
const app = express();
// 建立 Prisma Client 實例
const dbUrl = process.env.DATABASE_URL || 'file:./prisma/lottery.db';
const adapter = new PrismaBetterSqlite3({
    url: dbUrl,
});
const prisma = new PrismaClient({ adapter });
// ============================================
// 檔案上傳設定
// ============================================
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});
/**
 * 根據到職日期計算角色
 * 基準日：2026/03/06
 *
 * - 到職 < 3 個月   → C 角色（不可抽獎）
 * - 到職 ≥ 3 個月 且 < 1 年 → B 角色（僅萬元以下）
 * - 到職 ≥ 1 年     → A 角色（可抽所有獎品）
 */
function calculateRoleByHireDate(hireDateStr) {
    const REFERENCE_DATE = new Date('2026-03-06');
    // 將 2024/01/01 轉換為 Date 物件
    const parts = hireDateStr.split('/');
    const hireDate = new Date(`${parts[0]}-${parts[1]}-${parts[2]}`);
    // 計算相差天數
    const diffTime = REFERENCE_DATE.getTime() - hireDate.getTime();
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    const diffMonths = diffDays / 30;
    if (diffMonths < 3) {
        return 'C'; // 到職未滿 3 個月
    }
    else if (diffMonths < 12) {
        return 'B'; // 到職 3 個月以上未滿 1 年
    }
    else {
        return 'A'; // 到職 1 年以上
    }
}
let lotteryState = {
    currentPrizeId: null,
    currentPrizeName: null,
    currentPrizeValue: null,
    isActive: false,
};
// ============================================
// Middleware
// ============================================
app.use(cors({
    origin: process.env.FRONTEND_URL || '*',
    credentials: true,
}));
app.use(express.json());
app.use((req, _res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
});
// ============================================
// 健康檢查
// ============================================
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', message: 'Lottery API is running' });
});
// ============================================
// 員工管理 API
// ============================================
/**
 * POST /api/checkin
 * 員工報到 API
 * Body: { employeeId: string }
 * 返回：員工資訊（姓名、員工編號、到職日期、部門、職位）
 */
app.post('/api/checkin', async (req, res) => {
    try {
        const { employeeId } = req.body;
        if (!employeeId) {
            return res.status(400).json({
                success: false,
                error: '請提供員工編號',
            });
        }
        // 查詢員工資料
        const employee = await prisma.employee.findUnique({
            where: { employeeId },
        });
        if (!employee) {
            return res.status(404).json({
                success: false,
                error: '找不到該員工編號',
            });
        }
        // 檢查是否已經報到過
        if (employee.hasCheckedIn) {
            return res.status(400).json({
                success: false,
                error: '該員工已經報到過',
                employee: {
                    name: employee.name,
                    employeeId: employee.employeeId,
                    checkedInAt: employee.checkedInAt,
                },
            });
        }
        // 更新報到狀態
        const updatedEmployee = await prisma.employee.update({
            where: { employeeId },
            data: {
                hasCheckedIn: true,
                checkedInAt: new Date(),
            },
        });
        // 檢查是否已經抽過獎
        const drawRecord = await prisma.drawRecord.findUnique({
            where: { employeeId: updatedEmployee.employeeId },
        });
        // 根據 roleType 判定職位
        let position = '';
        switch (updatedEmployee.roleType) {
            case 'A':
                position = 'A級員工（到職≥1年）';
                break;
            case 'B':
                position = 'B級員工（到職3個月~1年）';
                break;
            case 'C':
                position = 'C級員工（到職<3個月）';
                break;
            default:
                position = '未分類';
        }
        console.log(`✅ 員工報到: ${updatedEmployee.name} (${updatedEmployee.employeeId})`);
        res.json({
            success: true,
            message: '報到成功',
            employee: {
                name: updatedEmployee.name,
                employeeId: updatedEmployee.employeeId,
                hireDate: updatedEmployee.hireDate || '未提供',
                department: updatedEmployee.department || '未分類',
                position,
                roleType: updatedEmployee.roleType,
                hasCheckedIn: updatedEmployee.hasCheckedIn,
                checkedInAt: updatedEmployee.checkedInAt,
                hasDrawn: !!drawRecord,
            },
        });
    }
    catch (error) {
        console.error('Error during check-in:', error);
        res.status(500).json({
            success: false,
            error: '報到失敗，請稍後再試',
        });
    }
});
/**
 * GET /api/employees
 * 取得所有員工資料
 */
app.get('/api/employees', async (_req, res) => {
    try {
        const employees = await prisma.employee.findMany({
            orderBy: { createdAt: 'asc' },
        });
        const employeesWithStatus = await Promise.all(employees.map(async (emp) => {
            const drawRecord = await prisma.drawRecord.findUnique({
                where: { employeeId: emp.employeeId },
            });
            return {
                id: emp.id,
                employeeId: emp.employeeId,
                name: emp.name,
                roleType: emp.roleType,
                department: emp.department,
                hireDate: emp.hireDate,
                hasCheckedIn: emp.hasCheckedIn,
                checkedInAt: emp.checkedInAt,
                hasDrawn: !!drawRecord,
                prize: drawRecord
                    ? { name: drawRecord.prizeName, value: drawRecord.prizeValue }
                    : null,
                createdAt: emp.createdAt,
            };
        }));
        res.json({
            success: true,
            employees: employeesWithStatus,
            total: employees.length,
        });
    }
    catch (error) {
        console.error('Error fetching employees:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch employees' });
    }
});
/**
 * POST /api/employees
 * 新增單一員工
 */
app.post('/api/employees', async (req, res) => {
    try {
        const { employeeId, name, roleType, department, hireDate } = req.body;
        if (!employeeId || !name || !roleType) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: employeeId, name, roleType',
            });
        }
        if (roleType !== 'A' && roleType !== 'B' && roleType !== 'C') {
            return res.status(400).json({
                success: false,
                error: 'roleType must be "A", "B", or "C"',
            });
        }
        const employee = await prisma.employee.create({
            data: { employeeId, name, roleType, department, hireDate },
        });
        res.status(201).json({
            success: true,
            employee,
        });
    }
    catch (error) {
        console.error('Error creating employee:', error);
        if (error.code === 'P2002') {
            res.status(400).json({
                success: false,
                error: `員工編號 ${req.body.employeeId} 已存在`,
            });
        }
        else {
            res.status(500).json({ success: false, error: 'Failed to create employee' });
        }
    }
});
/**
 * POST /api/employees/batch
 * 批次匯入員工資料（JSON 格式）
 */
app.post('/api/employees/batch', async (req, res) => {
    try {
        const { employees } = req.body;
        if (!Array.isArray(employees) || employees.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Invalid employees data',
            });
        }
        const result = await prisma.employee.createMany({
            data: employees,
        });
        res.status(201).json({
            success: true,
            count: result.count,
            message: `成功匯入 ${result.count} 位員工`,
        });
    }
    catch (error) {
        console.error('Error creating employees:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create employees',
        });
    }
});
/**
 * POST /api/employees/upload-csv
 * 上傳 CSV 檔案批次匯入員工
 *
 * CSV 格式：
 * 員編,姓名,扣繳單位名稱,到職日期,部門名稱,部門代碼,職位名稱,參加
 *
 * 角色判定規則（基準日：2026/03/06）：
 * - 到職 < 3 個月   → C 角色（不可抽獎）
 * - 到職 ≥ 3 個月 且 < 1 年 → B 角色（僅萬元以下）
 * - 到職 ≥ 1 年     → A 角色（可抽所有獎品）
 */
app.post('/api/employees/upload-csv', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: '請上傳 CSV 檔案',
            });
        }
        // 解析 CSV
        const csvContent = req.file.buffer.toString('utf-8');
        const records = parse(csvContent, {
            skip_empty_lines: true,
            relax_column_count: true,
        });
        const employees = [];
        const skipped = [];
        const REFERENCE_DATE = new Date('2026-03-06');
        // 跳過前 3 行（標題）
        for (let i = 3; i < records.length; i++) {
            const row = records[i];
            if (!row || row.length < 8)
                continue;
            const employeeId = row[0]?.trim();
            const name = row[1]?.trim();
            const company = row[2]?.trim();
            const hireDate = row[3]?.trim();
            const department = row[4]?.trim();
            const attendance = row[7]?.trim();
            // 只處理有出席的員工
            if (!employeeId || !name || !hireDate) {
                skipped.push({ row: i + 1, reason: '缺少必要欄位' });
                continue;
            }
            if (attendance !== '是，我會出席') {
                skipped.push({ employeeId, name, reason: '不克參加' });
                continue;
            }
            // 根據到職日期計算角色
            const roleType = calculateRoleByHireDate(hireDate);
            employees.push({
                employeeId,
                name,
                roleType,
                department: department || company || '未分類',
                hireDate,
            });
        }
        if (employees.length === 0) {
            return res.status(400).json({
                success: false,
                error: '沒有有效的員工資料',
                skipped,
            });
        }
        // 檢查哪些員工編號已經存在
        const existingEmployees = await prisma.employee.findMany({
            where: {
                employeeId: {
                    in: employees.map((e) => e.employeeId),
                },
            },
            select: { employeeId: true },
        });
        const existingIds = new Set(existingEmployees.map((e) => e.employeeId));
        // 過濾掉已存在的員工
        const newEmployees = employees.filter((e) => !existingIds.has(e.employeeId));
        const duplicates = employees.filter((e) => existingIds.has(e.employeeId));
        if (newEmployees.length === 0) {
            return res.status(400).json({
                success: false,
                error: '所有員工編號都已存在',
                duplicates: duplicates.map((e) => e.employeeId),
            });
        }
        // 批次匯入新員工
        const result = await prisma.employee.createMany({
            data: newEmployees,
        });
        // 統計角色分布
        const roleStats = {
            A: newEmployees.filter((e) => e.roleType === 'A').length,
            B: newEmployees.filter((e) => e.roleType === 'B').length,
            C: newEmployees.filter((e) => e.roleType === 'C').length,
        };
        res.status(201).json({
            success: true,
            count: result.count,
            message: `成功匯入 ${result.count} 位員工`,
            stats: roleStats,
            duplicates: duplicates.length > 0 ? duplicates.map((e) => e.employeeId) : undefined,
            skipped: skipped.length > 0 ? skipped : undefined,
        });
        console.log(`✅ CSV 匯入完成: ${result.count} 位員工`);
        console.log(`   A 角色: ${roleStats.A} 人`);
        console.log(`   B 角色: ${roleStats.B} 人`);
        console.log(`   C 角色: ${roleStats.C} 人`);
    }
    catch (error) {
        console.error('Error uploading CSV:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to upload CSV',
        });
    }
});
/**
 * DELETE /api/employees/:id
 * 刪除員工
 */
app.delete('/api/employees/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const hasDrawRecord = await prisma.drawRecord.findFirst({
            where: {
                employee: { id: parseInt(id) },
            },
        });
        if (hasDrawRecord) {
            return res.status(400).json({
                success: false,
                error: '該員工已有抽獎記錄，無法刪除',
            });
        }
        await prisma.employee.delete({
            where: { id: parseInt(id) },
        });
        res.json({
            success: true,
            message: '員工已刪除',
        });
    }
    catch (error) {
        console.error('Error deleting employee:', error);
        res.status(500).json({ success: false, error: 'Failed to delete employee' });
    }
});
// ============================================
// 獎品管理 API
// ============================================
/**
 * GET /api/prizes
 * 取得所有獎品資料
 */
app.get('/api/prizes', async (_req, res) => {
    try {
        const prizes = await prisma.prize.findMany({
            orderBy: { value: 'desc' },
        });
        res.json({
            success: true,
            prizes,
            total: prizes.length,
        });
    }
    catch (error) {
        console.error('Error fetching prizes:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch prizes' });
    }
});
/**
 * POST /api/prizes
 * 新增獎品
 */
app.post('/api/prizes', async (req, res) => {
    try {
        const { name, value, quantity, imageUrl } = req.body;
        if (!name || value === undefined || quantity === undefined) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: name, value, quantity',
            });
        }
        if (value <= 0 || quantity <= 0) {
            return res.status(400).json({
                success: false,
                error: 'value and quantity must be greater than 0',
            });
        }
        const prize = await prisma.prize.create({
            data: {
                name,
                value,
                quantity,
                remaining: quantity,
                imageUrl,
            },
        });
        res.status(201).json({
            success: true,
            prize,
        });
    }
    catch (error) {
        console.error('Error creating prize:', error);
        res.status(500).json({ success: false, error: 'Failed to create prize' });
    }
});
/**
 * PUT /api/prizes/:id
 * 更新獎品
 */
app.put('/api/prizes/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, value, quantity, imageUrl } = req.body;
        const prize = await prisma.prize.update({
            where: { id: parseInt(id) },
            data: {
                name,
                value,
                quantity,
                remaining: quantity,
                imageUrl,
            },
        });
        res.json({
            success: true,
            prize,
        });
    }
    catch (error) {
        console.error('Error updating prize:', error);
        res.status(500).json({ success: false, error: 'Failed to update prize' });
    }
});
/**
 * DELETE /api/prizes/:id
 * 刪除獎品
 */
app.delete('/api/prizes/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const hasDrawRecord = await prisma.drawRecord.findFirst({
            where: { prizeId: parseInt(id) },
        });
        if (hasDrawRecord) {
            return res.status(400).json({
                success: false,
                error: '該獎項已有抽獎記錄，無法刪除',
            });
        }
        await prisma.prize.delete({
            where: { id: parseInt(id) },
        });
        res.json({
            success: true,
            message: '獎項已刪除',
        });
    }
    catch (error) {
        console.error('Error deleting prize:', error);
        res.status(500).json({ success: false, error: 'Failed to delete prize' });
    }
});
// ============================================
// 抽獎狀態管理 API
// ============================================
/**
 * POST /api/lottery/set-current-prize
 * 設定當前要抽的獎項（主持人選擇）
 * Body: { prizeId: number }
 */
app.post('/api/lottery/set-current-prize', async (req, res) => {
    try {
        const { prizeId } = req.body;
        if (!prizeId) {
            return res.status(400).json({
                success: false,
                error: 'prizeId is required',
            });
        }
        const prize = await prisma.prize.findUnique({
            where: { id: prizeId },
        });
        if (!prize) {
            return res.status(404).json({
                success: false,
                error: '獎品不存在',
            });
        }
        if (prize.remaining <= 0) {
            return res.status(400).json({
                success: false,
                error: '該獎品已抽完',
            });
        }
        lotteryState = {
            currentPrizeId: prize.id,
            currentPrizeName: prize.name,
            currentPrizeValue: prize.value,
            isActive: true,
        };
        console.log(`🎯 當前獎項已設定: ${prize.name} (${prize.value}元)`);
        res.json({
            success: true,
            message: `已設定當前獎項: ${prize.name}`,
            currentPrize: {
                id: prize.id,
                name: prize.name,
                value: prize.value,
                quantity: prize.quantity,
                remaining: prize.remaining,
                imageUrl: prize.imageUrl,
            },
        });
    }
    catch (error) {
        console.error('Error setting current prize:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to set current prize',
        });
    }
});
/**
 * GET /api/lottery/current-prize
 * 取得當前要抽的獎項（大螢幕顯示用）
 */
app.get('/api/lottery/current-prize', async (_req, res) => {
    try {
        if (!lotteryState.currentPrizeId) {
            return res.json({
                success: true,
                currentPrize: null,
                message: '尚未設定當前獎項',
            });
        }
        // 重新從資料庫取得最新的獎品資訊（剩餘數量可能已變動）
        const prize = await prisma.prize.findUnique({
            where: { id: lotteryState.currentPrizeId },
        });
        if (!prize) {
            lotteryState = {
                currentPrizeId: null,
                currentPrizeName: null,
                currentPrizeValue: null,
                isActive: false,
            };
            return res.json({
                success: true,
                currentPrize: null,
                message: '當前獎項已被刪除',
            });
        }
        res.json({
            success: true,
            currentPrize: {
                id: prize.id,
                name: prize.name,
                value: prize.value,
                quantity: prize.quantity,
                remaining: prize.remaining,
                imageUrl: prize.imageUrl,
            },
            isActive: lotteryState.isActive,
        });
    }
    catch (error) {
        console.error('Error getting current prize:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get current prize',
        });
    }
});
/**
 * POST /api/lottery/clear-current-prize
 * 清除當前獎項（抽完該獎項後）
 */
app.post('/api/lottery/clear-current-prize', (_req, res) => {
    lotteryState = {
        currentPrizeId: null,
        currentPrizeName: null,
        currentPrizeValue: null,
        isActive: false,
    };
    console.log('🔄 當前獎項已清除');
    res.json({
        success: true,
        message: '當前獎項已清除',
    });
});
// ============================================
// 抽獎功能 API
// ============================================
/**
 * POST /api/draw/batch
 * 批次抽獎
 * Body: { count: number, prizeId?: number }
 *
 * 如果沒有指定 prizeId，會使用當前設定的獎項
 * 範例：一次抽 10 個 1000 元的獎品
 * { "count": 10, "prizeId": 1 }
 */
app.post('/api/draw/batch', async (req, res) => {
    try {
        let { count, prizeId } = req.body;
        // 如果沒有指定 prizeId，使用當前設定的獎項
        if (!prizeId && lotteryState.currentPrizeId) {
            prizeId = lotteryState.currentPrizeId;
            console.log(`使用當前獎項: ${lotteryState.currentPrizeName}`);
        }
        if (!count || count <= 0 || count > 100) {
            return res.status(400).json({
                success: false,
                error: 'count 必須大於 0 且小於等於 100',
            });
        }
        const results = [];
        let succeeded = 0;
        let failed = 0;
        let stopped = false;
        let stopReason = '';
        for (let i = 0; i < count; i++) {
            const availableEmployees = await getAvailableEmployees(prisma);
            if (availableEmployees.length === 0) {
                stopped = true;
                stopReason = 'all_drawn';
                break;
            }
            const randomIndex = Math.floor(Math.random() * availableEmployees.length);
            const selectedEmployee = availableEmployees[randomIndex];
            let selectedPrizeId = prizeId || null;
            if (!selectedPrizeId) {
                selectedPrizeId = await drawRandomPrize(prisma, selectedEmployee.roleType);
            }
            else {
                const specifiedPrize = await prisma.prize.findUnique({
                    where: { id: selectedPrizeId },
                });
                if (specifiedPrize) {
                    if (selectedEmployee.roleType === 'B' && specifiedPrize.value >= 10000) {
                        results.push({
                            success: false,
                            message: '🎤 請大喊老闆加碼！',
                            employee: {
                                id: selectedEmployee.employeeId,
                                name: selectedEmployee.name,
                                roleType: selectedEmployee.roleType,
                                department: selectedEmployee.department,
                            },
                            reason: 'role_not_eligible',
                        });
                        failed++;
                        continue;
                    }
                    if (specifiedPrize.remaining <= 0) {
                        selectedPrizeId = null;
                    }
                }
            }
            if (!selectedPrizeId) {
                results.push({
                    success: false,
                    message: '🎤 請大喊老闆加碼！',
                    employee: {
                        id: selectedEmployee.employeeId,
                        name: selectedEmployee.name,
                        roleType: selectedEmployee.roleType,
                        department: selectedEmployee.department,
                    },
                    reason: 'no_available_prizes',
                });
                failed++;
                continue;
            }
            const prize = await prisma.prize.findUnique({
                where: { id: selectedPrizeId },
            });
            if (!prize || prize.remaining <= 0) {
                failed++;
                continue;
            }
            const [record] = await prisma.$transaction([
                prisma.drawRecord.create({
                    data: {
                        employeeId: selectedEmployee.employeeId,
                        prizeId: selectedPrizeId,
                        prizeName: prize.name,
                        prizeValue: prize.value,
                    },
                    include: {
                        employee: true,
                        prize: true,
                    },
                }),
                prisma.prize.update({
                    where: { id: selectedPrizeId },
                    data: { remaining: { decrement: 1 } },
                }),
            ]);
            results.push({
                success: true,
                employee: {
                    id: record.employee.employeeId,
                    name: record.employee.name,
                    roleType: record.employee.roleType,
                    department: record.employee.department,
                },
                prize: {
                    id: record.prize.id,
                    name: record.prize.name,
                    value: record.prize.value,
                    imageUrl: record.prize.imageUrl,
                },
                drawnAt: record.drawnAt,
            });
            succeeded++;
            console.log(`🎉 ${selectedEmployee.name} won ${prize.name}!`);
            // 檢查當前獎項是否抽完，自動清除
            if (lotteryState.currentPrizeId === prize.id && prize.remaining - 1 <= 0) {
                lotteryState = {
                    currentPrizeId: null,
                    currentPrizeName: null,
                    currentPrizeValue: null,
                    isActive: false,
                };
                console.log(`🔄 ${prize.name} 已抽完，當前獎項已自動清除`);
            }
        }
        res.json({
            success: true,
            results,
            summary: {
                total: count,
                succeeded,
                failed,
                stopped,
                stopReason,
            },
        });
    }
    catch (error) {
        console.error('Error during batch draw:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to execute batch draw',
        });
    }
});
/**
 * GET /api/draw/records
 * 取得所有抽獎記錄
 */
app.get('/api/draw/records', async (_req, res) => {
    try {
        const records = await prisma.drawRecord.findMany({
            include: {
                employee: true,
                prize: true,
            },
            orderBy: { drawnAt: 'desc' },
        });
        res.json({
            success: true,
            records: records.map((record) => ({
                id: record.id,
                employee: {
                    id: record.employee.employeeId,
                    name: record.employee.name,
                    roleType: record.employee.roleType,
                    department: record.employee.department,
                },
                prize: {
                    id: record.prize.id,
                    name: record.prize.name,
                    value: record.prize.value,
                    imageUrl: record.prize.imageUrl,
                },
                drawnAt: record.drawnAt,
            })),
            total: records.length,
        });
    }
    catch (error) {
        console.error('Error fetching draw records:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch draw records',
        });
    }
});
/**
 * GET /api/draw/latest
 * 取得最新的 N 筆中獎記錄（用於大螢幕輪詢）
 * Query: ?limit=10
 */
app.get('/api/draw/latest', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const records = await prisma.drawRecord.findMany({
            include: {
                employee: true,
                prize: true,
            },
            orderBy: { drawnAt: 'desc' },
            take: limit,
        });
        res.json({
            success: true,
            records: records.map((record) => ({
                id: record.id,
                employee: {
                    id: record.employee.employeeId,
                    name: record.employee.name,
                    roleType: record.employee.roleType,
                    department: record.employee.department,
                },
                prize: {
                    id: record.prize.id,
                    name: record.prize.name,
                    value: record.prize.value,
                    imageUrl: record.prize.imageUrl,
                },
                drawnAt: record.drawnAt,
            })),
            total: records.length,
        });
    }
    catch (error) {
        console.error('Error fetching latest records:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch latest records',
        });
    }
});
// ============================================
// 統計 API
// ============================================
/**
 * GET /api/stats
 * 取得完整統計資料
 */
app.get('/api/stats', async (_req, res) => {
    try {
        const totalEmployees = await prisma.employee.count();
        const checkedInCount = await prisma.employee.count({ where: { hasCheckedIn: true } });
        const drawnCount = await prisma.drawRecord.count();
        const roleACount = await prisma.employee.count({ where: { roleType: 'A' } });
        const roleBCount = await prisma.employee.count({ where: { roleType: 'B' } });
        const roleCCount = await prisma.employee.count({ where: { roleType: 'C' } });
        const totalPrizesAgg = await prisma.prize.aggregate({
            _sum: { quantity: true, remaining: true },
        });
        const allPrizes = await prisma.prize.findMany();
        const totalValue = allPrizes.reduce((sum, p) => sum + p.value * p.quantity, 0);
        const distributedRecords = await prisma.drawRecord.aggregate({
            _sum: { prizeValue: true },
        });
        const prizesUnder10k = allPrizes.filter((p) => p.value < 10000);
        const prizesOver10k = allPrizes.filter((p) => p.value >= 10000);
        const under10kCount = prizesUnder10k.reduce((sum, p) => sum + p.quantity, 0);
        const under10kRemaining = prizesUnder10k.reduce((sum, p) => sum + p.remaining, 0);
        const over10kCount = prizesOver10k.reduce((sum, p) => sum + p.quantity, 0);
        const over10kRemaining = prizesOver10k.reduce((sum, p) => sum + p.remaining, 0);
        const drawRecords = await prisma.drawRecord.findMany();
        const avgValue = drawRecords.length > 0
            ? drawRecords.reduce((sum, r) => sum + r.prizeValue, 0) / drawRecords.length
            : 0;
        const maxValue = drawRecords.length > 0 ? Math.max(...drawRecords.map((r) => r.prizeValue)) : 0;
        const minValue = drawRecords.length > 0 ? Math.min(...drawRecords.map((r) => r.prizeValue)) : 0;
        res.json({
            success: true,
            stats: {
                employees: {
                    total: totalEmployees,
                    checkedIn: checkedInCount,
                    notCheckedIn: totalEmployees - checkedInCount,
                    drawn: drawnCount,
                    undrawn: totalEmployees - drawnCount,
                    roleA: roleACount,
                    roleB: roleBCount,
                    roleC: roleCCount,
                },
                prizes: {
                    total: totalPrizesAgg._sum.quantity || 0,
                    remaining: totalPrizesAgg._sum.remaining || 0,
                    totalValue,
                    distributedValue: distributedRecords._sum.prizeValue || 0,
                    byValue: [
                        {
                            range: '0-10000',
                            count: under10kCount,
                            remaining: under10kRemaining,
                        },
                        {
                            range: '10000+',
                            count: over10kCount,
                            remaining: over10kRemaining,
                        },
                    ],
                },
                draws: {
                    total: drawRecords.length,
                    avgValue: Math.round(avgValue),
                    maxValue,
                    minValue,
                },
            },
        });
    }
    catch (error) {
        console.error('Error fetching statistics:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch statistics',
        });
    }
});
// ============================================
// 系統管理 API
// ============================================
/**
 * POST /api/reset
 * 重置抽獎系統
 */
app.post('/api/reset', async (req, res) => {
    try {
        const { confirm } = req.body;
        if (confirm !== true) {
            return res.status(400).json({
                success: false,
                error: '需要 confirm: true 參數以確認重置',
            });
        }
        const deletedRecordsCount = await prisma.drawRecord.count();
        await prisma.drawRecord.deleteMany({});
        const prizes = await prisma.prize.findMany();
        await Promise.all(prizes.map((prize) => prisma.prize.update({
            where: { id: prize.id },
            data: { remaining: prize.quantity },
        })));
        res.json({
            success: true,
            message: '抽獎記錄已重置',
            details: {
                deletedRecords: deletedRecordsCount,
                resetPrizes: prizes.length,
            },
        });
    }
    catch (error) {
        console.error('Error resetting database:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to reset database',
        });
    }
});
// ============================================
// 啟動伺服器
// ============================================
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`📝 API endpoints:`);
    console.log(`   POST /api/employees/batch - 批次匯入員工`);
    console.log(`   POST /api/prizes - 新增獎品`);
    console.log(`   POST /api/draw/batch - 批次抽獎`);
    console.log(`   GET  /api/draw/latest - 查詢最新中獎者（大螢幕用）`);
    console.log(`   GET  /api/stats - 統計資料`);
});
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down gracefully...');
    await prisma.$disconnect();
    process.exit(0);
});
//# sourceMappingURL=index.js.map