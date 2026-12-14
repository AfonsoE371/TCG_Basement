import { useEffect, useState } from 'react'
import './style.css'
import profileImage from './assets/teste.jpg'

const API = 'https://api.tcgdex.net/v2/en'
const PAGE_SIZE = 24

function App() {
  const [cards, setCards] = useState([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [setFilter, setSetFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [rarityFilter, setRarityFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [sortOrder, setSortOrder] = useState('ASC')
  const [sets, setSets] = useState([])
  const [types, setTypes] = useState([])
  const [rarities, setRarities] = useState([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(true)

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    setPage(1)
    setCards([])
  }, [debouncedSearch, setFilter, typeFilter, rarityFilter, categoryFilter, sortOrder])

  useEffect(() => {
    Promise.all([
      fetch(`${API}/sets`).then(response => response.json()),
      fetch(`${API}/types`).then(response => response.json()),
      fetch(`${API}/rarities`).then(response => response.json()),
    ]).then(([setData, typeData, rarityData]) => {
      setSets(setData)
      setTypes(typeData)
      setRarities(rarityData)
    }).catch(() => {
      setError('Could not load filter options.')
    })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')

    const params = new URLSearchParams()
    if (debouncedSearch) params.set('name', debouncedSearch)
    if (setFilter) params.set('set.id', setFilter)
    if (typeFilter) params.set('types', typeFilter)
    if (rarityFilter) params.set('rarity', rarityFilter)
    if (categoryFilter) params.set('category', categoryFilter)
    params.set('sort:field', 'name')
    params.set('sort:order', sortOrder)
    params.set('pagination:page', String(page))
    params.set('pagination:itemsPerPage', String(PAGE_SIZE))

    fetch(`${API}/cards?${params.toString()}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load cards')
        return response.json()
      })
      .then(data => {
        setCards(currentCards => page === 1 ? data : [...currentCards, ...data])
        setHasMore(data.length === PAGE_SIZE)
      })
      .catch(fetchError => {
        if (fetchError.name !== 'AbortError') {
          setError(fetchError.message)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [page, debouncedSearch, setFilter, typeFilter, rarityFilter, categoryFilter, sortOrder])

  function clearFilters() {
    setSearch('')
    setSetFilter('')
    setTypeFilter('')
    setRarityFilter('')
    setCategoryFilter('')
    setSortOrder('ASC')
  }

  return (
    <>
      <header className="header">
        <h1>TCG Basement</h1>
        <div className="buttons">
          <button>Home</button>
          <div className="account">
            <button>Login</button>
            <img className="pfp" src={profileImage} alt="Profile" />
          </div>
        </div>
      </header>

      <main className="content">
        <div className="filters">
          <input
            type="search"
            placeholder="Search cards..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />

          <select value={setFilter} onChange={event => setSetFilter(event.target.value)}>
            <option value="">All sets</option>
            {sets.map(set => (
              <option key={set.id} value={set.id}>{set.name}</option>
            ))}
          </select>

          <select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
            <option value="">All types</option>
            {types.map(type => <option key={type} value={type}>{type}</option>)}
          </select>

          <select value={rarityFilter} onChange={event => setRarityFilter(event.target.value)}>
            <option value="">All rarities</option>
            {rarities.map(rarity => <option key={rarity} value={rarity}>{rarity}</option>)}
          </select>

          <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
            <option value="">All categories</option>
            <option value="Pokemon">Pokemon</option>
            <option value="Trainer">Trainer</option>
            <option value="Energy">Energy</option>
          </select>

          <select value={sortOrder} onChange={event => setSortOrder(event.target.value)}>
            <option value="ASC">Name: A-Z</option>
            <option value="DESC">Name: Z-A</option>
          </select>

          <button className="clear-button" type="button" onClick={clearFilters}>Clear</button>
        </div>

        {error && <p className="status error">{error}</p>}

        <div className="cards">
          {cards.map(card => (
            <article className="card" key={card.id}>
              {card.image ? (
                <img src={`${card.image}/low.png`} alt={card.name} loading="lazy" />
              ) : (
                <div className="card-placeholder">
                  <strong>{card.name}</strong>
                  <span>{card.localId}</span>
                </div>
              )}
              <h2>{card.name}</h2>
              <p>{card.id}</p>
            </article>
          ))}
        </div>

        {!loading && cards.length === 0 && !error && (
          <p className="status">No cards match these filters.</p>
        )}

        {loading && <p className="status">Loading cards...</p>}

        {!loading && hasMore && cards.length > 0 && (
          <button className="load-more" type="button" onClick={() => setPage(currentPage => currentPage + 1)}>
            Load more
          </button>
        )}
      </main>
    </>
  )
}

export default App
