// Chess piece symbols (using Unicode chess characters)
const PIECES = {
    w: {
        k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙'
    },
    b: {
        k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
    }
};

class ChessBoard {
    constructor(elementId, options = {}) {
        this.element = document.getElementById(elementId);
        this.onMove = options.onMove || (() => {});
        this.onSquareClick = options.onSquareClick || (() => {});
        this.orientation = options.orientation || 'white';
        this.interactive = options.interactive !== false;
        
        this.selectedSquare = null;
        this.validMoves = [];
        this.lastMove = null;
        this.board = [];
        
        this.init();
    }
    
    init() {
        this.element.innerHTML = '';
        this.board = [];
        
        // Create 8x8 grid
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const square = document.createElement('div');
                square.className = 'square ' + ((row + col) % 2 === 0 ? 'light' : 'dark');
                square.dataset.row = row;
                square.dataset.col = col;
                
                // Convert to algebraic notation
                const file = String.fromCharCode(97 + col);
                const rank = 8 - row;
                square.dataset.square = file + rank;
                
                if (this.interactive) {
                    square.addEventListener('click', () => this.handleSquareClick(square));
                }
                
                this.element.appendChild(square);
                this.board.push(square);
            }
        }
    }
    
    handleSquareClick(square) {
        const squareName = square.dataset.square;
        
        // If a square is already selected
        if (this.selectedSquare) {
            const from = this.selectedSquare.dataset.square;
            const to = squareName;
            
            // Check if this is a valid move from our validMoves list
            const validMove = this.validMoves.find(m => m.to === to);
            
            if (validMove) {
                // Make the move
                this.onMove({
                    from: from,
                    to: to,
                    promotion: validMove.promotion || 'q'
                });
                this.clearSelection();
            } else if (square === this.selectedSquare) {
                // Deselect if clicking the same square
                this.clearSelection();
            } else {
                // Check if clicking another of our pieces
                const piece = square.querySelector('.piece');
                if (piece && piece.dataset.color === (this.orientation === 'white' ? 'w' : 'b')) {
                    // Select the new piece
                    this.selectSquare(square);
                } else {
                    // Try to move anyway - let server validate
                    this.onMove({
                        from: from,
                        to: to,
                        promotion: 'q'
                    });
                    this.clearSelection();
                }
            }
        } else {
            // Select the square
            this.selectSquare(square);
        }
        
        this.onSquareClick(squareName);
    }
    
    selectSquare(square) {
        this.clearSelection();
        
        // Check if square has a piece
        const piece = square.querySelector('.piece');
        if (!piece) return;
        
        this.selectedSquare = square;
        square.classList.add('selected');
        
        // Request valid moves from game logic
        this.onSquareClick(square.dataset.square, true);
    }
    
    showValidMoves(moves) {
        this.validMoves = moves;
        
        moves.forEach(move => {
            const square = this.getSquare(move.to);
            if (square) {
                if (move.captured) {
                    square.classList.add('valid-capture');
                } else {
                    square.classList.add('valid-move');
                }
            }
        });
    }
    
    clearSelection() {
        if (this.selectedSquare) {
            this.selectedSquare.classList.remove('selected');
        }
        this.selectedSquare = null;
        this.validMoves = [];
        
        // Clear all valid move indicators
        this.board.forEach(square => {
            square.classList.remove('valid-move', 'valid-capture');
        });
    }
    
    getSquare(squareName) {
        return this.board.find(sq => sq.dataset.square === squareName);
    }
    
    setPosition(fen) {
        // Clear board
        this.board.forEach(square => {
            square.innerHTML = '';
            square.classList.remove('last-move', 'check');
        });
        
        // Parse FEN
        const [position] = fen.split(' ');
        const rows = position.split('/');
        
        rows.forEach((row, rowIndex) => {
            let colIndex = 0;
            
            for (const char of row) {
                if (char >= '1' && char <= '8') {
                    colIndex += parseInt(char);
                } else {
                    const color = char === char.toLowerCase() ? 'b' : 'w';
                    const pieceType = char.toLowerCase();
                    const pieceSymbol = PIECES[color][pieceType];
                    
                    const square = this.getSquareFromCoords(rowIndex, colIndex);
                    if (square) {
                        const piece = document.createElement('div');
                        piece.className = `piece ${color === 'w' ? 'white' : 'black'}`;
                        piece.textContent = pieceSymbol;
                        piece.dataset.type = pieceType;
                        piece.dataset.color = color;
                        square.appendChild(piece);
                    }
                    
                    colIndex++;
                }
            }
        });
    }
    
    getSquareFromCoords(row, col) {
        const file = String.fromCharCode(97 + col);
        const rank = 8 - row;
        return this.getSquare(file + rank);
    }
    
    highlightLastMove(from, to) {
        // Clear previous
        this.board.forEach(sq => sq.classList.remove('last-move'));
        
        // Highlight new
        const fromSquare = this.getSquare(from);
        const toSquare = this.getSquare(to);
        
        if (fromSquare) fromSquare.classList.add('last-move');
        if (toSquare) toSquare.classList.add('last-move');
        
        this.lastMove = { from, to };
    }
    
    highlightCheck(squareName) {
        this.board.forEach(sq => sq.classList.remove('check'));
        
        if (squareName) {
            const square = this.getSquare(squareName);
            if (square) square.classList.add('check');
        }
    }
    
    flip() {
        this.element.classList.toggle('flipped');
    }
    
    setOrientation(color) {
        this.orientation = color;
        if (color === 'black') {
            this.element.classList.add('flipped');
        } else {
            this.element.classList.remove('flipped');
        }
    }
    
    getCapturedPieces(fen) {
        // Parse FEN and count pieces to determine captures
        const pieceCount = {
            w: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
            b: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 }
        };
        
        const [position] = fen.split(' ');
        const currentCount = {
            w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
            b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }
        };
        
        for (const char of position) {
            if (char >= '1' && char <= '8') continue;
            if (char === '/') continue;
            
            const color = char === char.toLowerCase() ? 'b' : 'w';
            const type = char.toLowerCase();
            if (currentCount[color][type] !== undefined) {
                currentCount[color][type]++;
            }
        }
        
        const captured = {
            byWhite: [],
            byBlack: []
        };
        
        for (const type in pieceCount.w) {
            const whiteCaptured = pieceCount.w[type] - currentCount.w[type];
            const blackCaptured = pieceCount.b[type] - currentCount.b[type];
            
            for (let i = 0; i < whiteCaptured; i++) {
                captured.byBlack.push(PIECES.w[type]);
            }
            for (let i = 0; i < blackCaptured; i++) {
                captured.byWhite.push(PIECES.b[type]);
            }
        }
        
        return captured;
    }
}

// Export for use in game.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ChessBoard;
}
