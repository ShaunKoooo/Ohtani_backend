import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { initializeSocketService } from './services/socketService.js';

// 載入環境變數
dotenv.config();

// 建立 Express 應用程式
const app = express();

// 建立 HTTP 伺服器（用於 Socket.IO）
const httpServer = createServer(app);

// 建立 Socket.IO 伺服器（用於即時推播抽獎結果）
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

// 建立 Prisma Client 實例（用於資料庫操作）
// Prisma 7.x 需要使用 adapter
const dbUrl = process.env.DATABASE_URL || 'file:./prisma/lottery.db';
const adapter = new PrismaBetterSqlite3({
  url: dbUrl,
});
export const prisma = new PrismaClient({ adapter });

// ============================================
// Middleware 設定
// ============================================

// 啟用 CORS（允許前端跨域請求）
app.use(cors());

// 啟用 JSON 解析（解析 request body）
app.use(express.json());

// ============================================
// 健康檢查端點
// ============================================

/**
 * GET /health
 * 檢查 API 是否正常運作
 */
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Lottery API is running' });
});

// ============================================
// 員工相關端點
// ============================================

/**
 * GET /api/employees
 * 取得所有員工資料
 */
app.get('/api/employees', async (req, res) => {
  try {
    const employees = await prisma.employee.findMany({
      orderBy: { createdAt: 'asc' }, // 按建立時間排序
    });
    res.json(employees);
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

/**
 * POST /api/employees
 * 新增單一員工
 * Body: { employeeId, name, roleType, department? }
 */
app.post('/api/employees', async (req, res) => {
  try {
    const { employeeId, name, roleType, department } = req.body;

    // 驗證必填欄位
    if (!employeeId || !name || !roleType) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const employee = await prisma.employee.create({
      data: {
        employeeId,
        name,
        roleType,
        department,
      },
    });

    res.status(201).json(employee);
  } catch (error) {
    console.error('Error creating employee:', error);
    res.status(500).json({ error: 'Failed to create employee' });
  }
});

/**
 * POST /api/employees/batch
 * 批次匯入員工資料
 * Body: { employees: [{ employeeId, name, roleType, department? }] }
 */
app.post('/api/employees/batch', async (req, res) => {
  try {
    const { employees } = req.body;

    // 驗證資料格式
    if (!Array.isArray(employees) || employees.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid employees data',
      });
    }

    // 批次建立員工
    const result = await prisma.employee.createMany({
      data: employees,
    });

    res.status(201).json({
      success: true,
      count: result.count,
      message: `成功匯入 ${result.count} 位員工`,
    });
  } catch (error) {
    console.error('Error creating employees:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create employees',
    });
  }
});

// ============================================
// 獎品相關端點
// ============================================

/**
 * GET /api/prizes
 * 取得所有獎品資料
 */
app.get('/api/prizes', async (req, res) => {
  try {
    const prizes = await prisma.prize.findMany({
      orderBy: { value: 'desc' }, // 按價值由高到低排序
    });
    res.json(prizes);
  } catch (error) {
    console.error('Error fetching prizes:', error);
    res.status(500).json({ error: 'Failed to fetch prizes' });
  }
});

/**
 * POST /api/prizes
 * 新增獎品
 * Body: { name, value, quantity, imageUrl? }
 */
app.post('/api/prizes', async (req, res) => {
  try {
    const { name, value, quantity, imageUrl } = req.body;

    // 驗證必填欄位
    if (!name || value === undefined || quantity === undefined) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const prize = await prisma.prize.create({
      data: {
        name,
        value,
        quantity,
        remaining: quantity, // 初始剩餘數量等於總數量
        imageUrl,
      },
    });

    res.status(201).json(prize);
  } catch (error) {
    console.error('Error creating prize:', error);
    res.status(500).json({ error: 'Failed to create prize' });
  }
});

/**
 * PUT /api/prizes/:id
 * 更新獎品資料
 * Body: { name, value, quantity, imageUrl? }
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
        remaining: quantity, // 重設剩餘數量
        imageUrl,
      },
    });

    res.json(prize);
  } catch (error) {
    console.error('Error updating prize:', error);
    res.status(500).json({ error: 'Failed to update prize' });
  }
});

/**
 * DELETE /api/prizes/:id
 * 刪除獎品
 */
app.delete('/api/prizes/:id', async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.prize.delete({
      where: { id: parseInt(id) },
    });

    res.json({ message: 'Prize deleted successfully' });
  } catch (error) {
    console.error('Error deleting prize:', error);
    res.status(500).json({ error: 'Failed to delete prize' });
  }
});

// ============================================
// 抽獎相關端點
// ============================================

/**
 * POST /api/draw/batch
 * 批次抽獎
 * Body: { count: number }
 *
 * 功能：
 * 1. 執行指定次數的抽獎
 * 2. 每次隨機選出一位尚未中獎的員工
 * 3. 根據員工角色篩選可抽的獎品
 * 4. 如果沒有獎品 → 回傳「🎤 請大喊老闆加碼！」
 * 5. 如果沒有未中獎員工 → 停止抽獎
 */
app.post('/api/draw/batch', async (req, res) => {
  try {
    const { count } = req.body;

    // 驗證輸入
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
      // 取得尚未中獎的員工
      const { getAvailableEmployees, drawRandomPrize } = await import('./services/drawService.js');
      const availableEmployees = await getAvailableEmployees(prisma);

      // 如果沒有未中獎員工，停止抽獎
      if (availableEmployees.length === 0) {
        stopped = true;
        stopReason = 'all_drawn';
        break;
      }

      // 隨機選擇一位員工
      const randomIndex = Math.floor(Math.random() * availableEmployees.length);
      const selectedEmployee = availableEmployees[randomIndex]!;

      // 根據員工角色選擇獎品
      const prizeId = await drawRandomPrize(prisma, selectedEmployee.roleType);

      if (!prizeId) {
        // 沒有適合的獎品 → 「老闆加碼」機制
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
        // 繼續下一輪（不停止）
        continue;
      }

      // 取得獎品資訊
      const prize = await prisma.prize.findUnique({
        where: { id: prizeId },
      });

      if (!prize) {
        failed++;
        continue;
      }

      // 建立中獎記錄
      const [record] = await prisma.$transaction([
        prisma.drawRecord.create({
          data: {
            employeeId: selectedEmployee.employeeId,
            prizeId,
            prizeName: prize.name,
            prizeValue: prize.value,
          },
          include: {
            employee: true,
            prize: true,
          },
        }),
        prisma.prize.update({
          where: { id: prizeId },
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
      });

      succeeded++;

      // 透過 Socket.IO 即時推播結果
      io.emit('drawResult', {
        winner: {
          id: record.employee.id,
          employeeId: record.employee.employeeId,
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
  } catch (error) {
    console.error('Error during batch draw:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to execute batch draw',
    });
  }
});

/**
 * GET /api/draw/records
 * 取得所有抽獎記錄（包含員工和獎品資訊）
 */
app.get('/api/draw/records', async (_req, res) => {
  try {
    const records = await prisma.drawRecord.findMany({
      include: {
        employee: true, // 包含員工資訊
        prize: true,    // 包含獎品資訊
      },
      orderBy: { drawnAt: 'desc' }, // 按抽獎時間由新到舊排序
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
        },
        drawnAt: record.drawnAt,
      })),
      total: records.length,
    });
  } catch (error) {
    console.error('Error fetching draw records:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch draw records',
    });
  }
});

/**
 * GET /api/stats
 * 取得完整統計資料（符合 PRD 規格）
 */
app.get('/api/stats', async (_req, res) => {
  try {
    // 員工統計
    const totalEmployees = await prisma.employee.count();
    const drawnCount = await prisma.drawRecord.count();
    const roleACount = await prisma.employee.count({ where: { roleType: 'A' } });
    const roleBCount = await prisma.employee.count({ where: { roleType: 'B' } });

    // 獎品統計
    const totalPrizesAgg = await prisma.prize.aggregate({
      _sum: { quantity: true, remaining: true },
    });

    const totalValue = await prisma.prize.aggregate({
      _sum: { value: true },
    });

    const distributedRecords = await prisma.drawRecord.aggregate({
      _sum: { prizeValue: true },
    });

    // 獎品價值區間統計
    const prizesUnder10k = await prisma.prize.findMany({
      where: { value: { lt: 10000 } },
    });
    const prizesOver10k = await prisma.prize.findMany({
      where: { value: { gte: 10000 } },
    });

    const under10kCount = prizesUnder10k.reduce((sum, p) => sum + p.quantity, 0);
    const under10kRemaining = prizesUnder10k.reduce((sum, p) => sum + p.remaining, 0);
    const over10kCount = prizesOver10k.reduce((sum, p) => sum + p.quantity, 0);
    const over10kRemaining = prizesOver10k.reduce((sum, p) => sum + p.remaining, 0);

    // 抽獎統計
    const drawRecords = await prisma.drawRecord.findMany();
    const avgValue = drawRecords.length > 0
      ? drawRecords.reduce((sum, r) => sum + r.prizeValue, 0) / drawRecords.length
      : 0;
    const maxValue = drawRecords.length > 0
      ? Math.max(...drawRecords.map((r) => r.prizeValue))
      : 0;
    const minValue = drawRecords.length > 0
      ? Math.min(...drawRecords.map((r) => r.prizeValue))
      : 0;

    res.json({
      success: true,
      stats: {
        employees: {
          total: totalEmployees,
          drawn: drawnCount,
          undrawn: totalEmployees - drawnCount,
          roleA: roleACount,
          roleB: roleBCount,
        },
        prizes: {
          total: totalPrizesAgg._sum.quantity || 0,
          remaining: totalPrizesAgg._sum.remaining || 0,
          totalValue: totalValue._sum.value || 0,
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
  } catch (error) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch statistics',
    });
  }
});

// ============================================
// 重置端點（用於測試）
// ============================================

/**
 * POST /api/reset
 * 重置抽獎系統（符合 PRD 規格）
 *
 * 功能：
 * 1. 刪除所有抽獎記錄
 * 2. 重置所有獎品的剩餘數量
 * 3. 透過 Socket.IO 通知所有客戶端重置
 */
app.post('/api/reset', async (req, res) => {
  try {
    const { confirm } = req.body;

    // 安全性檢查：需要 confirm: true
    if (confirm !== true) {
      return res.status(400).json({
        success: false,
        error: '需要 confirm: true 參數以確認重置',
      });
    }

    // 記錄重置前的數量
    const deletedRecordsCount = await prisma.drawRecord.count();

    // 刪除所有抽獎記錄
    await prisma.drawRecord.deleteMany({});

    // 取得所有獎品並重置剩餘數量
    const prizes = await prisma.prize.findMany();
    await Promise.all(
      prizes.map((prize) =>
        prisma.prize.update({
          where: { id: prize.id },
          data: { remaining: prize.quantity },
        })
      )
    );

    // 通知所有客戶端系統已重置
    io.emit('reset');

    res.json({
      success: true,
      message: '抽獎記錄已重置',
      details: {
        deletedRecords: deletedRecordsCount,
        resetPrizes: prizes.length,
      },
    });
  } catch (error) {
    console.error('Error resetting database:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reset database',
    });
  }
});

// ============================================
// 初始化 Socket.IO 服務
// ============================================
initializeSocketService(io, prisma);

// ============================================
// 啟動伺服器
// ============================================
const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);

  // 每 30 秒記錄一次連線數（用於監控）
  setInterval(() => {
    const connectedCount = io.engine.clientsCount;
    if (connectedCount > 0) {
      console.log(`👥 Current connections: ${connectedCount}`);
    }
  }, 30000);
});

// ============================================
// 優雅關閉
// ============================================
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});
