const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const { Chess } = require('chess.js');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Store game rooms
const rooms = new Map();

// Generate random room ID
function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  // Create a new room
  socket.on('createRoom', () => {
    const roomId = generateRoomId();
    rooms.set(roomId, {
      players: [socket.id],
      game: new Chess(),
      currentPlayer: 'w',
      white: socket.id,
      black: null,
      gameOver: false
    });
    socket.join(roomId);
    socket.emit('roomCreated', { roomId, color: 'white' });
    console.log(`Room ${roomId} created by ${socket.id}`);
  });

  // Join an existing room
  socket.on('joinRoom', (roomId) => {
    roomId = roomId.toUpperCase();
    const room = rooms.get(roomId);
    
    if (!room) {
      socket.emit('error', 'Room not found');
      return;
    }
    
    if (room.players.length >= 2) {
      socket.emit('error', 'Room is full');
      return;
    }

    room.players.push(socket.id);
    room.black = socket.id;
    socket.join(roomId);
    
    socket.emit('joinedRoom', { 
      roomId, 
      color: 'black',
      fen: room.game.fen()
    });
    
    // Notify both players that game is starting
    io.to(roomId).emit('gameStart', {
      white: room.white,
      black: room.black,
      fen: room.game.fen()
    });
    
    console.log(`Player ${socket.id} joined room ${roomId}`);
  });

  // Get valid moves for a square
  socket.on('getValidMoves', ({ roomId, square }) => {
    roomId = roomId.toUpperCase();
    const room = rooms.get(roomId);
    
    if (!room || room.gameOver) return;
    
    // Validate it's the player's turn
    const isWhite = socket.id === room.white;
    const isBlack = socket.id === room.black;
    
    if (room.game.turn() === 'w' && !isWhite) return;
    if (room.game.turn() === 'b' && !isBlack) return;
    
    // Get valid moves for the selected square
    const moves = room.game.moves({
      square: square,
      verbose: true
    });
    
    socket.emit('validMoves', { square, moves });
  });

  // Handle moves
  socket.on('makeMove', ({ roomId, move }) => {
    roomId = roomId.toUpperCase();
    const room = rooms.get(roomId);
    
    if (!room || room.gameOver) return;
    
    // Validate it's the player's turn
    const isWhite = socket.id === room.white;
    const isBlack = socket.id === room.black;
    
    if (room.game.turn() === 'w' && !isWhite) return;
    if (room.game.turn() === 'b' && !isBlack) return;
    
    // Try to make the move
    try {
      const result = room.game.move(move);
      
      if (result) {
        // Valid move
        const gameState = {
          fen: room.game.fen(),
          move: result,
          turn: room.game.turn(),
          isCheck: room.game.isCheck(),
          isCheckmate: room.game.isCheckmate(),
          isDraw: room.game.isDraw(),
          isStalemate: room.game.isStalemate()
        };
        
        io.to(roomId).emit('moveMade', gameState);
        
        if (room.game.isGameOver()) {
          room.gameOver = true;
          let winner = null;
          if (room.game.isCheckmate()) {
            winner = room.game.turn() === 'w' ? 'black' : 'white';
          }
          io.to(roomId).emit('gameOver', { winner, reason: getGameEndReason(room.game) });
        }
      }
    } catch (e) {
      socket.emit('invalidMove', move);
    }
  });

  // Handle player resignation
  socket.on('resign', (roomId) => {
    roomId = roomId.toUpperCase();
    const room = rooms.get(roomId);
    if (!room) return;
    
    const isWhite = socket.id === room.white;
    const winner = isWhite ? 'black' : 'white';
    room.gameOver = true;
    
    io.to(roomId).emit('gameOver', { winner, reason: 'resignation' });
  });

  // Handle draw offer
  socket.on('offerDraw', (roomId) => {
    roomId = roomId.toUpperCase();
    socket.to(roomId).emit('drawOffered');
  });

  socket.on('acceptDraw', (roomId) => {
    roomId = roomId.toUpperCase();
    const room = rooms.get(roomId);
    if (!room) return;
    
    room.gameOver = true;
    io.to(roomId).emit('gameOver', { winner: null, reason: 'draw' });
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    
    // Find and clean up rooms
    for (const [roomId, room] of rooms.entries()) {
      if (room.players.includes(socket.id)) {
        io.to(roomId).emit('playerDisconnected', socket.id);
        rooms.delete(roomId);
        console.log(`Room ${roomId} deleted due to disconnect`);
      }
    }
  });
});

function getGameEndReason(game) {
  if (game.isCheckmate()) return 'checkmate';
  if (game.isStalemate()) return 'stalemate';
  if (game.isDraw()) {
    if (game.isThreefoldRepetition()) return 'threefold repetition';
    if (game.isInsufficientMaterial()) return 'insufficient material';
    return 'draw';
  }
  return 'unknown';
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Chess server running on port ${PORT}`);
});
