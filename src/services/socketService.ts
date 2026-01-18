import { Server, Socket } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import { drawRandomPrize, getAvailableEmployees } from './drawService.js';

/**
 * Socket.IO 服務
 * 負責處理 WebSocket 連線和即時通訊
 *
 * 系統流程：
 * 1. 參加者用手機輸入員工編號，連上 WebSocket (join 事件)
 * 2. 主持人按下「開始抽獎」(hostDraw 事件)
 * 3. 後端隨機選出一位尚未中獎的員工
 * 4. 推送結果：
 *    - 所有人收到 drawResult（顯示中獎者資訊）
 *    - 中獎者額外收到 youWon（顯示恭喜畫面）
 *    - 其他人收到 keepWaiting（顯示繼續等候）
 */

// 儲存連線的 Socket，key 是 employeeId
const connectedUsers = new Map<string, Socket>();

/**
 * 初始化 Socket.IO 服務
 */
export function initializeSocketService(io: Server, prisma: PrismaClient) {
  console.log('🔌 Initializing Socket.IO service...');

  io.on('connection', (socket: Socket) => {
    console.log(`✅ Client connected: ${socket.id}`);

    // ============================================
    // 參加者加入抽獎
    // ============================================

    /**
     * 參加者輸入員工編號加入抽獎
     * 接收：{ employeeId: string }
     */
    socket.on('join', async (data: { employeeId: string }) => {
      try {
        const { employeeId } = data;

        console.log(`👤 Employee joining: ${employeeId}`);

        // 驗證員工 ID
        if (!employeeId) {
          socket.emit('error', { message: '請輸入員工編號' });
          return;
        }

        // 檢查員工是否存在
        const employee = await prisma.employee.findUnique({
          where: { employeeId },
        });

        if (!employee) {
          socket.emit('error', { message: '員工編號不存在，請確認後再試' });
          return;
        }

        // 檢查員工是否已經中獎
        const existingRecord = await prisma.drawRecord.findUnique({
          where: { employeeId },
        });

        if (existingRecord) {
          // 已中獎，發送中獎資訊
          socket.emit('alreadyWon', {
            message: '您已經抽過獎了',
            prize: {
              name: existingRecord.prizeName,
              value: existingRecord.prizeValue,
            },
            drawnAt: existingRecord.drawnAt,
          });
          return;
        }

        // 儲存連線
        connectedUsers.set(employeeId, socket);

        // 將 employeeId 存到 socket data 中
        socket.data.employeeId = employeeId;

        // 發送加入成功訊息
        socket.emit('joinSuccess', {
          message: `歡迎 ${employee.name}！請等待主持人開始抽獎`,
          employee: {
            id: employee.id,
            employeeId: employee.employeeId,
            name: employee.name,
            roleType: employee.roleType,
            department: employee.department,
          },
        });

        console.log(`✅ ${employee.name} (${employeeId}) joined successfully`);

        // 通知所有人目前參與人數
        const currentParticipants = connectedUsers.size;
        io.emit('participantsUpdate', { count: currentParticipants });
      } catch (error) {
        console.error('Error joining:', error);
        socket.emit('error', { message: '加入失敗，請稍後再試' });
      }
    });

    // ============================================
    // 主持人觸發抽獎
    // ============================================

    /**
     * 主持人觸發抽獎
     * 接收：{ hostKey?: string } (可選：驗證主持人身份)
     *
     * 流程：
     * 1. 隨機選出一位尚未中獎的員工
     * 2. 隨機選出一個獎品
     * 3. 建立抽獎記錄
     * 4. 推送結果給所有連線者
     */
    socket.on('hostDraw', async (data?: { hostKey?: string; prizeId?: number }) => {
      try {
        console.log('🎲 Host triggered draw...');

        // （選用）驗證主持人身份
        // if (data?.hostKey !== process.env.HOST_KEY) {
        //   socket.emit('error', { message: '無權限執行抽獎' });
        //   return;
        // }

        // 取得所有尚未中獎的員工
        const availableEmployees = await getAvailableEmployees(prisma);

        if (availableEmployees.length === 0) {
          socket.emit('error', { message: '已經沒有可以抽獎的員工了' });
          io.emit('lotteryEnded', { message: '抽獎已結束，所有員工都已抽過獎' });
          return;
        }

        // 隨機選擇一位員工
        const randomIndex = Math.floor(Math.random() * availableEmployees.length);
        const selectedEmployee = availableEmployees[randomIndex];

        if (!selectedEmployee) {
          socket.emit('error', { message: '選擇員工時發生錯誤' });
          return;
        }

        // 選擇獎品（可以由主持人指定，或根據員工角色隨機選擇）
        let prizeId: number | null = data?.prizeId ?? null;
        if (!prizeId) {
          // 根據員工角色隨機選擇獎品
          // A 角色可以抽所有獎品，B 角色只能抽萬元以下
          prizeId = await drawRandomPrize(prisma, selectedEmployee.roleType);
        }

        if (!prizeId) {
          socket.emit('error', {
            message: `已經沒有適合 ${selectedEmployee.roleType} 角色的獎品了`,
          });
          io.emit('lotteryEnded', {
            message: `抽獎已結束，沒有適合 ${selectedEmployee.roleType} 角色的獎品了`,
          });
          return;
        }

        // 取得獎品資訊
        const prize = await prisma.prize.findUnique({
          where: { id: prizeId },
        });

        if (!prize || prize.remaining <= 0) {
          socket.emit('error', { message: '獎品不可用' });
          return;
        }

        // 建立抽獎記錄並更新獎品剩餘數量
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

        console.log(`🎉 ${selectedEmployee.name} won ${prize.name}!`);

        // ===== 推送結果給所有人 =====

        // 1. 廣播抽獎結果給所有連線者（用於大螢幕和更新列表）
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

        // 2. 發送「恭喜中獎」訊息給中獎者
        const winnerSocket = connectedUsers.get(selectedEmployee.employeeId);
        if (winnerSocket) {
          winnerSocket.emit('youWon', {
            message: `🎉 恭喜您抽中 ${prize.name}！`,
            prize: {
              id: prize.id,
              name: prize.name,
              value: prize.value,
              imageUrl: prize.imageUrl,
            },
            employee: {
              name: selectedEmployee.name,
            },
          });
        }

        // 3. 發送「繼續等候」訊息給其他連線的參加者
        connectedUsers.forEach((userSocket, empId) => {
          if (empId !== selectedEmployee.employeeId) {
            userSocket.emit('keepWaiting', {
              message: '很可惜，本輪未中獎，請繼續等待下一輪',
              winner: selectedEmployee.name,
              prize: prize.name,
            });
          }
        });

        // 4. 更新統計資料
        const totalEmployees = await prisma.employee.count();
        const drawnCount = await prisma.drawRecord.count();
        const remainingPrizes = await prisma.prize.aggregate({
          _sum: { remaining: true },
        });

        io.emit('statisticsUpdate', {
          employees: {
            total: totalEmployees,
            drawn: drawnCount,
            remaining: totalEmployees - drawnCount,
          },
          prizes: {
            remaining: remainingPrizes._sum.remaining || 0,
          },
        });
      } catch (error) {
        console.error('Error during draw:', error);
        socket.emit('error', { message: '抽獎時發生錯誤' });
      }
    });

    // ============================================
    // 其他功能
    // ============================================

    /**
     * 取得當前統計資料
     */
    socket.on('getStatistics', async () => {
      try {
        const totalEmployees = await prisma.employee.count();
        const drawnCount = await prisma.drawRecord.count();

        const totalPrizes = await prisma.prize.aggregate({
          _sum: { quantity: true },
        });

        const remainingPrizes = await prisma.prize.aggregate({
          _sum: { remaining: true },
        });

        socket.emit('statisticsUpdate', {
          employees: {
            total: totalEmployees,
            drawn: drawnCount,
            remaining: totalEmployees - drawnCount,
          },
          prizes: {
            total: totalPrizes._sum.quantity || 0,
            remaining: remainingPrizes._sum.remaining || 0,
            drawn: (totalPrizes._sum.quantity || 0) - (remainingPrizes._sum.remaining || 0),
          },
          participants: {
            connected: connectedUsers.size,
          },
        });
      } catch (error) {
        console.error('Error fetching statistics:', error);
        socket.emit('error', { message: '無法取得統計資料' });
      }
    });

    /**
     * 取得所有抽獎記錄
     */
    socket.on('getDrawRecords', async () => {
      try {
        const records = await prisma.drawRecord.findMany({
          include: {
            employee: true,
            prize: true,
          },
          orderBy: { drawnAt: 'desc' },
        });
        socket.emit('drawRecordsUpdate', records);
      } catch (error) {
        console.error('Error fetching draw records:', error);
        socket.emit('error', { message: '無法取得抽獎記錄' });
      }
    });

    /**
     * 取得所有獎品列表
     */
    socket.on('getPrizes', async () => {
      try {
        const prizes = await prisma.prize.findMany({
          orderBy: { value: 'desc' },
        });
        socket.emit('prizesUpdate', prizes);
      } catch (error) {
        console.error('Error fetching prizes:', error);
        socket.emit('error', { message: '無法取得獎品列表' });
      }
    });

    /**
     * 主持人廣播訊息
     */
    socket.on('adminBroadcast', (data: { message: string; type?: string }) => {
      console.log(`📢 Admin broadcast: ${data.message}`);
      io.emit('announcement', {
        message: data.message,
        type: data.type || 'info',
        timestamp: new Date(),
      });
    });

    /**
     * 開始抽獎活動（主持人通知）
     */
    socket.on('startLottery', () => {
      console.log('🚀 Lottery started by host');
      io.emit('lotteryStarted', {
        message: '抽獎活動即將開始！',
        timestamp: new Date(),
      });
    });

    /**
     * 結束抽獎活動（主持人通知）
     */
    socket.on('endLottery', async () => {
      console.log('🏁 Lottery ended by host');

      const totalEmployees = await prisma.employee.count();
      const drawnCount = await prisma.drawRecord.count();

      io.emit('lotteryEnded', {
        message: '抽獎活動已結束！',
        timestamp: new Date(),
        statistics: {
          totalEmployees,
          drawnCount,
          remaining: totalEmployees - drawnCount,
        },
      });
    });

    // ============================================
    // 連線中斷
    // ============================================

    /**
     * 當客戶端斷線時
     */
    socket.on('disconnect', () => {
      const employeeId = socket.data.employeeId;
      if (employeeId) {
        connectedUsers.delete(employeeId);
        console.log(`❌ Employee ${employeeId} disconnected`);

        // 通知所有人目前參與人數
        io.emit('participantsUpdate', { count: connectedUsers.size });
      } else {
        console.log(`❌ Client disconnected: ${socket.id}`);
      }
    });

    /**
     * 錯誤處理
     */
    socket.on('error', (error) => {
      console.error(`Socket error from ${socket.id}:`, error);
    });
  });

  console.log('✅ Socket.IO service initialized');
}

/**
 * ============================================
 * Socket.IO 事件說明
 * ============================================
 *
 * 【參加者可發送的事件】
 * - join: 加入抽獎 { employeeId: string }
 * - getStatistics: 請求統計資料
 * - getDrawRecords: 請求抽獎記錄
 * - getPrizes: 請求獎品列表
 *
 * 【主持人可發送的事件】
 * - hostDraw: 執行抽獎 { hostKey?: string, prizeId?: number }
 * - startLottery: 開始抽獎活動
 * - endLottery: 結束抽獎活動
 * - adminBroadcast: 廣播訊息 { message: string, type?: string }
 *
 * 【伺服器會發送的事件】
 *
 * 給所有人：
 * - drawResult: 抽獎結果（顯示中獎者和獎品）
 * - statisticsUpdate: 統計資料更新
 * - participantsUpdate: 參與人數更新
 * - announcement: 公告訊息
 * - lotteryStarted: 抽獎活動開始
 * - lotteryEnded: 抽獎活動結束
 * - reset: 系統重置
 *
 * 給個別參加者：
 * - joinSuccess: 加入成功
 * - youWon: 恭喜中獎（只發給中獎者）
 * - keepWaiting: 繼續等候（發給未中獎者）
 * - alreadyWon: 已經抽過獎了
 * - error: 錯誤訊息
 * - drawRecordsUpdate: 抽獎記錄
 * - prizesUpdate: 獎品列表
 */
