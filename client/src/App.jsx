import { useState } from 'react'
import './style.css'

function App() {
  const [count, setCount] = useState(0)

  return (
    <>
      <div className="header">
        <h1>TCG Basement</h1>
        <div className="buttons">
          <button>Home</button>
          <button>Login</button>
          <img className='pfp' src="" alt="pfp" />
        </div>
      </div>
    </>
  )
}

export default App
