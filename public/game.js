// Game state
let socket;
let board;
let currentRoom = null;
let playerColor = null;
let gameActive = false;
let isMyTurn = false;

// DOM Elements
const menuScreen = document.getElementById('menuScreen');
const waitingScreen = document.getElementById('waitingScreen');
const gameScreen = document.getElementById('gameScreen');
const createRoomBtn = document.getElementById('createRoomBtn');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const roomIdInput = document.getElementById('roomIdInput');
const displayRoomId = document.getElementById('displayRoomId');
const copyRoomIdBtn = document.getElementById('copyRoomIdBtn');
const turnIndicator = document.getElementById('turnIndicator');
const gameMessage = document.getElementById('gameMessage');
const myColorDisplay = document.getElementById('myColor');
const opponentColorDisplay = document.getElementById('opponentColor');
const resignBtn = document.getElementById('resignBtn');
const offerDrawBtn = document.getElementById('offerDrawBtn');
const newGameBtn = document.getElementById('newGameBtn');
const drawModal = document.getElementById('drawModal');
const acceptDrawBtn = document.getElementById('acceptDrawBtn');
const declineDrawBtn = document.getElementById('declineDrawBtn');
const gameOverModal = document.getElementById('gameOverModal');
const gameOverTitle = document.getElementById('gameOverTitle');
const gameOverMessage = document.getElementById('gameOverMessage');
const playAgainBtn = document.getElementById('playAgainBtn');
const capturedByWhite = document.getElementById('capturedByWhite');
const capturedByBlack = document.getElementById('capturedByBlack');

// Initialize
function init() {
    // Connect to Socket.io
    socket = io();
    
    setupEventListeners();
    setupSocketListeners();
    
    // Check for room ID in URL
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
        roomIdInput.value = roomFromUrl;
    }
}

function setupEventListeners() {
    createRoomBtn.addEventListener('click', () => {
        socket.emit('createRoom');
    });
    
    joinRoomBtn.addEventListener('click', () => {
        const roomId = roomIdInput.value.trim();
        if (roomId) {
            socket.emit('joinRoom', roomId);
        }
    });
    
    roomIdInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            joinRoomBtn.click();
        }
    });
    
    copyRoomIdBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(currentRoom);
        copyRoomIdBtn.textContent = 'Copied!';
        setTimeout(() => {
            copyRoomIdBtn.textContent = 'Copy';
        }, 2000);
    });
    
    resignBtn.addEventListener('click', () => {
        if (gameActive && confirm('Are you sure you want to resign?')) {
            socket.emit('resign', currentRoom);
        }
    });
    
    offerDrawBtn.addEventListener('click', () => {
        if (gameActive) {
            socket.emit('offerDraw', currentRoom);
            showMessage('Draw offered. Waiting for response...');
        }
    });
    
    acceptDrawBtn.addEventListener('click', () => {
        socket.emit('acceptDraw', currentRoom);
        drawModal.classList.add('hidden');
    });
    
    declineDrawBtn.addEventListener('click', () => {
        drawModal.classList.add('hidden');
        socket.emit('declineDraw', currentRoom);
    });
    
    newGameBtn.addEventListener('click', resetGame);
    playAgainBtn.addEventListener('click', resetGame);
}

function setupSocketListeners() {
    socket.on('connect', () => {
        console.log('Connected to server');
    });
    
    socket.on('roomCreated', ({ roomId, color }) => {
        currentRoom = roomId;
        playerColor = color;
        
        displayRoomId.textContent = roomId;
        showScreen('waiting');
        
        // Update URL
        window.history.replaceState({}, '', `?room=${roomId}`);
    });
    
    socket.on('joinedRoom', ({ roomId, color, fen }) => {
        currentRoom = roomId;
        playerColor = color;
        
        showScreen('game');
        initBoard(fen);
    });
    
    socket.on('gameStart', ({ white, black, fen }) => {
        showScreen('game');
        initBoard(fen);
        gameActive = true;
        
        myColorDisplay.textContent = playerColor === 'white' ? 'White' : 'Black';
        opponentColorDisplay.textContent = playerColor === 'white' ? 'Black' : 'White';
        
        updateTurnIndicator('w');
        showMessage('Game started! Good luck!');
    });
    
    socket.on('moveMade', (gameState) => {
        board.setPosition(gameState.fen);
        board.highlightLastMove(gameState.move.from, gameState.move.to);
        
        // Update captured pieces display
        const captured = board.getCapturedPieces(gameState.fen);
        updateCapturedPieces(captured);
        
        updateTurnIndicator(gameState.turn);
        
        if (gameState.isCheck) {
            showMessage('Check!');
            // Find king position and highlight
            const kingSquare = findKingSquare(gameState.fen, gameState.turn);
            board.highlightCheck(kingSquare);
        } else {
            gameMessage.textContent = '';
            board.highlightCheck(null);
        }
        
        isMyTurn = gameState.turn === (playerColor === 'white' ? 'w' : 'b');
    });
    
    socket.on('gameOver', ({ winner, reason }) => {
        gameActive = false;
        
        let title, message;
        
        if (winner === null) {
            title = 'Game Drawn!';
            message = `Draw by ${reason}`;
        } else if (winner === playerColor) {
            title = 'You Won! 🎉';
            message = `Victory by ${reason}`;
        } else {
            title = 'You Lost';
            message = `Defeat by ${reason}`;
        }
        
        gameOverTitle.textContent = title;
        gameOverMessage.textContent = message;
        gameOverModal.classList.remove('hidden');
        
        resignBtn.classList.add('hidden');
        offerDrawBtn.classList.add('hidden');
        newGameBtn.classList.remove('hidden');
    });
    
    socket.on('drawOffered', () => {
        drawModal.classList.remove('hidden');
    });
    
    socket.on('invalidMove', (move) => {
        showMessage('Invalid move!');
    });
    
    socket.on('error', (message) => {
        alert(message);
    });
    
    socket.on('playerDisconnected', () => {
        showMessage('Opponent disconnected!');
        gameActive = false;
        
        gameOverTitle.textContent = 'Opponent Disconnected';
        gameOverMessage.textContent = 'The other player has left the game.';
        gameOverModal.classList.remove('hidden');
    });
}

function initBoard(fen) {
    board = new ChessBoard('chessboard', {
        orientation: playerColor,
        interactive: true,
        onMove: handleMove,
        onSquareClick: handleSquareClick
    });
    
    board.setOrientation(playerColor);
    board.setPosition(fen);
    
    isMyTurn = playerColor === 'white';
}

function handleMove(move) {
    if (!gameActive || !isMyTurn) return;
    
    socket.emit('makeMove', {
        roomId: currentRoom,
        move: move
    });
}

function handleSquareClick(square, isSelection = false) {
    if (!gameActive || !isMyTurn) return;
    
    if (isSelection) {
        // Get valid moves from server
        socket.emit('getValidMoves', {
            roomId: currentRoom,
            square: square
        });
    }
}

// Handle valid moves from server
socket.on('validMoves', ({ square, moves }) => {
    if (board) {
        board.showValidMoves(moves);
    }
});

function updateTurnIndicator(turn) {
    const isWhiteTurn = turn === 'w';
    turnIndicator.textContent = isWhiteTurn ? "White's Turn" : "Black's Turn";
    turnIndicator.classList.toggle('black-turn', !isWhiteTurn);
    
    isMyTurn = (turn === 'w' && playerColor === 'white') || 
               (turn === 'b' && playerColor === 'black');
}

function updateCapturedPieces(captured) {
    capturedByWhite.innerHTML = captured.byWhite
        .map(p => `<span class="captured-piece">${p}</span>`)
        .join('');
    
    capturedByBlack.innerHTML = captured.byBlack
        .map(p => `<span class="captured-piece">${p}</span>`)
        .join('');
}

function findKingSquare(fen, color) {
    const [position] = fen.split(' ');
    const rows = position.split('/');
    const kingChar = color === 'w' ? 'K' : 'k';
    
    for (let rowIndex = 0; rowIndex < 8; rowIndex++) {
        let colIndex = 0;
        for (const char of rows[rowIndex]) {
            if (char >= '1' && char <= '8') {
                colIndex += parseInt(char);
            } else if (char === kingChar) {
                const file = String.fromCharCode(97 + colIndex);
                const rank = 8 - rowIndex;
                return file + rank;
            } else {
                colIndex++;
            }
        }
    }
    return null;
}

function showMessage(msg) {
    gameMessage.textContent = msg;
    if (msg) {
        setTimeout(() => {
            if (gameMessage.textContent === msg) {
                gameMessage.textContent = '';
            }
        }, 3000);
    }
}

function showScreen(screen) {
    menuScreen.classList.add('hidden');
    waitingScreen.classList.add('hidden');
    gameScreen.classList.add('hidden');
    
    switch (screen) {
        case 'menu':
            menuScreen.classList.remove('hidden');
            break;
        case 'waiting':
            waitingScreen.classList.remove('hidden');
            break;
        case 'game':
            gameScreen.classList.remove('hidden');
            break;
    }
}

function resetGame() {
    gameOverModal.classList.add('hidden');
    drawModal.classList.add('hidden');
    
    resignBtn.classList.remove('hidden');
    offerDrawBtn.classList.remove('hidden');
    newGameBtn.classList.add('hidden');
    
    currentRoom = null;
    playerColor = null;
    gameActive = false;
    
    window.history.replaceState({}, '', window.location.pathname);
    showScreen('menu');
}

// Start the game
init();
