import { TournamentManager } from './components/TournamentManager';

function App() {
  return (
    <main className="App">
      <header className="app-header">
        <h1 className="app-title">
          <span className="app-title-cyan">PONG: </span>
          <span className="app-title-magenta">TOURNAMENT</span>
        </h1>
        <div className="app-subtitle">Neon Cyber Arena</div>
      </header>
      <TournamentManager />
    </main>
  )
}

export default App
