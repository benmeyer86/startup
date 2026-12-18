import React from 'react';
import './play.css';

function isRed(card) {
  return card.suit === '♥' || card.suit === '♦';
}

function removeSelectedCardRun(board, selected) {
  if (!selected) return null;

  if (selected.pile === 'waste') {
    if (selected.index !== board.waste.length - 1) return null;
    return {
      cards: [board.waste[selected.index]],
      board: { ...board, waste: board.waste.slice(0, -1) },
    };
  }

  if (selected.pile === 'foundation') {
    const foundation = board.foundations[selected.index];
    if (selected.index < 0 || selected.index >= board.foundations.length || !foundation?.length) {
      return null;
    }

    return {
      cards: [foundation[foundation.length - 1]],
      board: {
        ...board,
        foundations: board.foundations.map((pile, index) =>
          index === selected.index ? pile.slice(0, -1) : pile,
        ),
      },
    };
  }

  const column = board.tableau[selected.column];
  const cards = column.slice(selected.index);
  if (!cards.length || cards.some((card) => !card.faceUp)) return null;

  const tableau = board.tableau.map((pile, index) => {
    if (index !== selected.column) return pile;
    const remaining = pile.slice(0, selected.index);
    if (remaining.length && !remaining[remaining.length - 1].faceUp) {
      remaining[remaining.length - 1] = { ...remaining[remaining.length - 1], faceUp: true };
    }
    return remaining;
  });

  return { cards, board: { ...board, tableau } };
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function PlayingCard({ card, selected, onClick }) {
  return (
    <button
      type="button"
      className={`playing-card ${card.faceUp ? 'face-up' : 'face-down'}${selected ? ' selected' : ''}${isRed(card) ? ' red-suit' : ''}`}
      onClick={onClick}
    >
      {card.faceUp
        ? <span className="card-corner">{card.rank}{card.suit}</span>
        : null}
    </button>
  );
}

export function Play({ user }) {
  const boardRef = React.useRef(null);
  const initialBoardRef = React.useRef(null);
  const historyRef = React.useRef([]);
  const gameAttemptRef = React.useRef(0);
  const startRequestKeyRef = React.useRef(null);
  const [board, setBoard] = React.useState(null);
  const [started, setStarted] = React.useState(false);
  const [dealDate, setDealDate] = React.useState(null);
  const [loadError, setLoadError] = React.useState(null);
  const [loadAttempt, setLoadAttempt] = React.useState(0);
  const [selected, setSelected] = React.useState(null);
  const [moves, setMoves] = React.useState(0);
  const [undoCount, setUndoCount] = React.useState(0);
  const [seconds, setSeconds] = React.useState(0);
  const [gameResult, setGameResult] = React.useState(null);
  const [recordMessage, setRecordMessage] = React.useState('');
  const gameEndedRef = React.useRef(false);
  const won = board?.foundations.every((pile) => pile.length === 13) ?? false;

  React.useEffect(() => {
    if (!started) return undefined;

    const controller = new AbortController();

    async function loadDailyDeal() {
      setLoadError(null);
      try {
        const response = await fetch('/api/deal/today', { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Could not load today's deal (${response.status}).`);
        }

        const deal = await response.json();
        if (!deal?.board || !Array.isArray(deal.board.stock)
          || !Array.isArray(deal.board.waste) || !Array.isArray(deal.board.foundations)
          || !Array.isArray(deal.board.tableau) || !deal.date) {
          throw new Error("The server returned an invalid daily deal.");
        }

        historyRef.current = [];
        initialBoardRef.current = deal.board;
        const gameAttempt = gameAttemptRef.current + 1;
        gameAttemptRef.current = gameAttempt;
        setUndoCount(0);
        setMoves(0);
        setSeconds(0);
        setSelected(null);
        setGameResult(null);
        setRecordMessage('');
        gameEndedRef.current = false;
        setBoard(deal.board);
        setDealDate(deal.date);
        setLoadError(null);
      } catch (error) {
        if (!(error instanceof Error) || error.name !== 'AbortError') {
          setLoadError(error instanceof Error ? error.message : 'Could not load today\'s deal.');
        }
      }
    }

    loadDailyDeal();
    return () => controller.abort();
  }, [started, loadAttempt]);

  React.useEffect(() => {
    if (!started || !dealDate || !user) return;
    const requestKey = `${user}:${dealDate}`;
    if (startRequestKeyRef.current === requestKey) return;
    startRequestKeyRef.current = requestKey;
    const gameAttempt = gameAttemptRef.current;

    fetch('/api/games', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: dealDate, success: false }),
    }).then(async (response) => {
      const result = response.status === 204 ? {} : await response.json();
      if (!response.ok) {
        throw new Error(result.msg || `Could not save game start (${response.status}).`);
      }
    }).catch((error) => {
      if (gameAttemptRef.current === gameAttempt && !gameEndedRef.current) {
        setRecordMessage(error instanceof Error
          ? error.message
          : 'Could not save game start.');
      }
    });
  }, [started, dealDate, user]);

  React.useEffect(() => {
    if (!started || loadError || won || gameResult) return undefined;
    const timer = window.setInterval(() => setSeconds((time) => time + 1), 1000);
    return () => window.clearInterval(timer);
  }, [started, loadError, won, gameResult]);

  React.useEffect(() => {
    if (won) finishGame();
  }, [won, user, dealDate, moves, seconds]);

  React.useEffect(() => {
    function clearSelectionOutsideBoard(event) {
      if (!boardRef.current?.contains(event.target)) {
        setSelected(null);
      }
    }

    document.addEventListener('pointerdown', clearSelectionOutsideBoard);
    return () => document.removeEventListener('pointerdown', clearSelectionOutsideBoard);
  }, []);

  function commitMove(nextBoard) {
    if (gameEndedRef.current) return;
    historyRef.current.push(board);
    setUndoCount(historyRef.current.length);
    setBoard(nextBoard);
    setMoves((count) => count + 1);
    setSelected(null);
  }

  function undoLastMove() {
    if (gameEndedRef.current) return;
    const previousBoard = historyRef.current.pop();
    if (!previousBoard) return;

    setUndoCount(historyRef.current.length);
    setBoard(previousBoard);
    setMoves((count) => count + 1);
    setSelected(null);
  }

  async function finishGame() {
    if (gameEndedRef.current || !dealDate) return;

    gameEndedRef.current = true;
    setGameResult('success');
    setSelected(null);
    const gameAttempt = gameAttemptRef.current;
    if (!user) {
      setRecordMessage('Log in to save this game to your statistics.');
      return;
    }

    try {
      const response = await fetch('/api/games', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: dealDate,
          success: true,
          moves,
          time: seconds,
        }),
      });
      const result = response.status === 204 ? {} : await response.json();
      if (!response.ok) {
        throw new Error(result.msg || `Could not save game (${response.status}).`);
      }

      if (gameAttemptRef.current === gameAttempt) {
        setRecordMessage('Game saved to your statistics.');
      }
    } catch (error) {
      if (gameAttemptRef.current === gameAttempt) {
        setRecordMessage(error instanceof Error ? error.message : 'Could not save game.');
      }
    }
  }

  function restartDeal() {
    if (!initialBoardRef.current) return;
    gameAttemptRef.current += 1;
    historyRef.current = [];
    setUndoCount(0);
    setMoves(0);
    setSeconds(0);
    setSelected(null);
    setGameResult(null);
    setRecordMessage('');
    gameEndedRef.current = false;
    setBoard(initialBoardRef.current);
  }

  function drawFromStock() {
    if (gameEndedRef.current) return;
    if (board.stock.length) {
      commitMove({
        ...board,
        stock: board.stock.slice(0, -1),
        waste: [...board.waste, { ...board.stock[board.stock.length - 1], faceUp: true }],
      });
    } else if (board.waste.length) {
      commitMove({
        ...board,
        stock: board.waste.slice().reverse().map((card) => ({ ...card, faceUp: false })),
        waste: [],
      });
    }
    setSelected(null);
  }

  function selectTableauCard(column, index) {
    if (gameEndedRef.current) return;
    const card = board.tableau[column][index];
    if (!card.faceUp) {
      if (index === board.tableau[column].length - 1) {
        const tableau = board.tableau.map((pile, pileIndex) =>
          pileIndex === column
            ? pile.map((item, cardIndex) => cardIndex === index ? { ...item, faceUp: true } : item)
            : pile,
        );
        commitMove({ ...board, tableau });
      }
      return;
    }

    if (selected && index === board.tableau[column].length - 1 && moveToTableau(column)) {
      return;
    }
    setSelected({ pile: 'tableau', column, index });
  }

  function moveToTableau(destination) {
    if (gameEndedRef.current) return false;
    if (selected?.pile === 'tableau' && selected.column === destination) return false;
    const result = removeSelectedCardRun(board, selected);
    if (!result) return false;

    const targetPile = result.board.tableau[destination];
    const movingCards = result.cards;
    const canPlace = targetPile.length
      ? targetPile[targetPile.length - 1].value === movingCards[0].value + 1
        && isRed(targetPile[targetPile.length - 1]) !== isRed(movingCards[0])
      : movingCards[0].value === 13;

    if (!canPlace) return false;

    const tableau = result.board.tableau.map((pile, index) =>
      index === destination ? [...pile, ...movingCards] : pile,
    );
    commitMove({ ...result.board, tableau });
    return true;
  }

  function moveToFoundation(foundationIndex) {
    if (gameEndedRef.current) return;
    const result = removeSelectedCardRun(board, selected);
    if (!result || result.cards.length !== 1) return;

    const card = result.cards[0];
    const foundation = result.board.foundations[foundationIndex];
    const canPlace = foundation.length
      ? foundation[foundation.length - 1].suit === card.suit
        && foundation[foundation.length - 1].value + 1 === card.value
      : card.value === 1;

    if (!canPlace) return;

    const foundations = result.board.foundations.map((pile, index) =>
      index === foundationIndex ? [...pile, card] : pile,
    );
    commitMove({ ...result.board, foundations });
  }

  function handleFoundationClick(foundationIndex) {
    if (gameEndedRef.current) return;
    if (selected?.pile === 'foundation' && selected.index === foundationIndex) {
      setSelected(null);
    } else if (selected) {
      moveToFoundation(foundationIndex);
    } else if (board.foundations[foundationIndex].length) {
      setSelected({ pile: 'foundation', index: foundationIndex });
    }
  }

  if (!started) {
    return (
      <main className="container">
        <h1>Solitaire Daily</h1>
        <button type="button" className="start-deal-button" onClick={() => setStarted(true)}>
          Start today&apos;s deal
        </button>
      </main>
    );
  }

  if (!board) {
    return (
      <main className="container">
        <h1>Solitaire Daily</h1>
        {loadError
          ? (
            <div role="alert">
              <p>{loadError}</p>
              <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                Try again
              </button>
            </div>
          )
          : <p role="status">Loading today&apos;s deal...</p>}
      </main>
    );
  }

  return (
    <main className="container">
      <h1>Solitaire Daily</h1>
      <section className="solitaire-game" ref={boardRef}>
        <div className="game-toolbar">
          <p>{user ? `Player: ${user}` : 'Move cards to build four suit foundations.'} · Daily deal: {dealDate}</p>
          <p>Moves: {moves} · Time: {formatTime(seconds)}</p>
          <button
            type="button"
            className="undo-button"
            onClick={undoLastMove}
            disabled={undoCount === 0 || gameResult !== null}
          >
            Undo
          </button>
          <button type="button" className="restart-button" onClick={restartDeal}>
            {gameResult ? 'Replay' : 'Restart'}
          </button>
        </div>

        <div className="solitaire-piles">
          <div className="top-piles">
            <button
              type="button"
              className={`card-slot stock-slot${board.stock.length ? ' stock-available' : ''}`}
              onClick={drawFromStock}
            >
              {board.stock.length ? '◆' : board.waste.length ? '↺' : ''}
            </button>
            <div className="card-slot waste-slot">
              {board.waste.length > 0 && (
                <PlayingCard
                  card={board.waste[board.waste.length - 1]}
                  selected={selected?.pile === 'waste'}
                  onClick={() => {
                    if (!gameEndedRef.current) {
                      setSelected({ pile: 'waste', index: board.waste.length - 1 });
                    }
                  }}
                />
              )}
            </div>
            <div className="foundations">
              {board.foundations.map((pile, index) => (
                <button
                  type="button"
                  className={`card-slot foundation-slot${pile.length ? ' has-card' : ''}${selected?.pile === 'foundation' && selected.index === index ? ' selected' : ''}`}
                  key={index}
                  onClick={() => handleFoundationClick(index)}
                >
                  {pile.length
                    ? <span className={`card-corner${isRed(pile[pile.length - 1]) ? ' red-suit' : ''}`}>{pile[pile.length - 1].rank}{pile[pile.length - 1].suit}</span>
                    : 'A'}
                </button>
              ))}
            </div>
          </div>

          <div className="tableau">
            {board.tableau.map((pile, column) => (
              <div
                className="tableau-column"
                key={column}
                onClick={() => moveToTableau(column)}
              >
                {pile.length === 0 && <div className="card-slot empty-column" />}
                {pile.map((card, index) => (
                  <div className="tableau-card" key={card.id} style={{ top: `${index * 1.25}rem` }}>
                    <PlayingCard
                      card={card}
                      selected={selected?.pile === 'tableau' && selected.column === column && index >= selected.index}
                      onClick={(event) => {
                        event.stopPropagation();
                        selectTableauCard(column, index);
                      }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        {won && <p className="win-message">You won!</p>}
        {gameResult && (
          <p className="game-result-message" role="status">
            Game completed.
            {recordMessage && ` ${recordMessage}`}
          </p>
        )}
      </section>
    </main>
  );
}
