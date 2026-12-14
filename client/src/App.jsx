import { useEffect, useState } from 'react'
import './style.css'

const API = 'https://api.tcgdex.net/v2/en'
const PAGE_SIZE = 48

function App() {
  const [cards, setCards] = useState([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [setFilter, setSetFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [rarityFilter, setRarityFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [sortBy, setSortBy] = useState('set.id')
  const [sortOrder, setSortOrder] = useState('ASC')
  const [sets, setSets] = useState([])
  const [types, setTypes] = useState([])
  const [rarities, setRarities] = useState([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(true)
  const [selectedCard, setSelectedCard] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [discordUser, setDiscordUser] = useState(null)
  const [currentView, setCurrentView] = useState('cards')
  const [binderCards, setBinderCards] = useState([])
  const [favoriteIds, setFavoriteIds] = useState([])
  const [decks, setDecks] = useState([])
  const [activeDeckId, setActiveDeckId] = useState('')

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    setPage(1)
    setCards([])
  }, [debouncedSearch, setFilter, typeFilter, rarityFilter, categoryFilter, sortBy, sortOrder])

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
    params.set('sort:field', sortBy)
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
  }, [page, debouncedSearch, setFilter, typeFilter, rarityFilter, categoryFilter, sortBy, sortOrder])

  useEffect(() => {
    async function loadDiscordSession() {
      try {
        const response = await fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        })
        const data = await response.json()
        setDiscordUser(data.user || null)
      } catch {
        setDiscordUser(null)
      }

      if (new URLSearchParams(window.location.search).get('auth') === 'success') {
        window.history.replaceState({}, '', window.location.pathname)
      }
    }

    loadDiscordSession()
  }, [])

  useEffect(() => {
    if (!selectedCard) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleEscape(event) {
      if (event.key === 'Escape') setSelectedCard(null)
    }

    window.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleEscape)
    }
  }, [selectedCard])

  async function openCard(card) {
    setDetailLoading(true)
    setSelectedCard({ name: card.name, id: card.id, image: card.image })

    try {
      const response = await fetch(`${API}/cards/${encodeURIComponent(card.id)}`)
      if (!response.ok) throw new Error('Could not load card details')
      setSelectedCard(await response.json())
    } catch (detailError) {
      setSelectedCard({
        name: card.name,
        id: card.id,
        image: card.image,
        detailError: detailError.message,
      })
    } finally {
      setDetailLoading(false)
    }
  }

  function closeCard() {
    setSelectedCard(null)
  }

  function loginWithDiscord() {
    window.location.href = '/api/auth/discord'
  }

  async function logoutDiscord() {
    await fetch('/api/auth/logout', { credentials: 'include' })
    setDiscordUser(null)
  }

  function clearFilters() {
    setSearch('')
    setSetFilter('')
    setTypeFilter('')
    setRarityFilter('')
    setCategoryFilter('')
    setSortBy('set.id')
    setSortOrder('ASC')
  }

  useEffect(() => {
    if (!discordUser?.id) {
      setBinderCards([])
      setFavoriteIds([])
      setDecks([])
      setActiveDeckId('')
      return
    }

    const accountKey = `tcg-basement:${discordUser.id}`
    try {
      const saved = JSON.parse(localStorage.getItem(accountKey) || '{}')
      setBinderCards(saved.binder || [])
      setFavoriteIds(saved.favorites || [])
      setDecks(saved.decks || [])
      setActiveDeckId(saved.activeDeckId || saved.decks?.[0]?.id || '')
    } catch {
      setBinderCards([])
      setFavoriteIds([])
      setDecks([])
      setActiveDeckId('')
    }
  }, [discordUser])

  useEffect(() => {
    if (!discordUser?.id) return

    const accountKey = `tcg-basement:${discordUser.id}`
    localStorage.setItem(accountKey, JSON.stringify({
      binder: binderCards,
      favorites: favoriteIds,
      decks,
      activeDeckId,
    }))
  }, [discordUser, binderCards, favoriteIds, decks, activeDeckId])

  function requireAccount() {
    if (!discordUser) {
      loginWithDiscord()
      return false
    }
    return true
  }

  function getCardRecord(card) {
    return {
      id: card.id,
      name: card.name,
      image: card.image || null,
      set: card.set?.name || card.set?.id || '',
      category: card.category || '',
      rarity: card.rarity || '',
      hp: card.hp || null,
    }
  }

  function toggleFavorite(card) {
    if (!requireAccount()) return
    setFavoriteIds(current => current.includes(card.id)
      ? current.filter(id => id !== card.id)
      : [...current, card.id])
  }

  function saveToBinder(card) {
    if (!requireAccount()) return
    const record = getCardRecord(card)
    setBinderCards(current => current.some(saved => saved.id === record.id)
      ? current
      : [...current, record])
  }

  function removeFromBinder(cardId) {
    setBinderCards(current => current.filter(card => card.id !== cardId))
  }

  function createDeck() {
    if (!requireAccount()) return
    const id = `deck-${Date.now()}`
    const deck = { id, name: `Deck ${decks.length + 1}`, cards: [] }
    setDecks(current => [...current, deck])
    setActiveDeckId(id)
  }

  function renameDeck(deckId, name) {
    setDecks(current => current.map(deck => deck.id === deckId ? { ...deck, name } : deck))
  }

  function deleteDeck(deckId) {
    setDecks(current => {
      const remaining = current.filter(deck => deck.id !== deckId)
      if (activeDeckId === deckId) setActiveDeckId(remaining[0]?.id || '')
      return remaining
    })
  }

  function addCardToDeck(card) {
    if (!requireAccount()) return
    if (!activeDeckId) createDeck()

    setDecks(current => current.map(deck => {
      if (deck.id !== activeDeckId) return deck
      const existing = deck.cards.find(saved => saved.id === card.id)
      if (existing && existing.quantity >= 4) return deck

      return {
        ...deck,
        cards: existing
          ? deck.cards.map(saved => saved.id === card.id
            ? { ...saved, quantity: saved.quantity + 1 }
            : saved)
          : [...deck.cards, { ...getCardRecord(card), quantity: 1 }],
      }
    }))
  }

  function removeCardFromDeck(cardId) {
    setDecks(current => current.map(deck => deck.id === activeDeckId
      ? { ...deck, cards: deck.cards.filter(card => card.id !== cardId) }
      : deck))
  }

  function changeDeckCardQuantity(cardId, quantity) {
    setDecks(current => current.map(deck => deck.id === activeDeckId
      ? {
          ...deck,
          cards: deck.cards
            .map(card => card.id === cardId ? { ...card, quantity } : card)
            .filter(card => card.quantity > 0),
        }
      : deck))
  }

  return (
    <>
      <header className="header">
        <h1>TCG Basement</h1>
        <div className="buttons">
          <button>Home</button>
          <div className="account">
            {discordUser ? (
              <>
                <span className="username">{discordUser.username}</span>
                <button onClick={logoutDiscord}>Logout</button>
                <img
                  className="pfp"
                  src={discordUser.avatarUrl || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"%3E%3Crect width="36" height="36" fill="%235a4a7a"/%3E%3C/svg%3E'}
                  alt={`${discordUser.username} profile`}
                />
              </>
            ) : (
              <button onClick={loginWithDiscord}>Login</button>
            )}
          </div>
        </div>
      </header>

      <main className="content">
        <div className="filters">
          <input
            className="search-input"
            type="search"
            placeholder="Search cards..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />

          <div className="filter-controls">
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

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={event => {
                const [field, order] = event.target.value.split(':')
                setSortBy(field)
                setSortOrder(order)
              }}
            >
              <option value="set.id:ASC">Pack: A-Z</option>
              <option value="set.id:DESC">Pack: Z-A</option>
              <option value="name:ASC">Name: A-Z</option>
              <option value="name:DESC">Name: Z-A</option>
            </select>

            <button className="clear-button" type="button" onClick={clearFilters}>Clear</button>
          </div>
        </div>

        {error && <p className="status error">{error}</p>}

        <div className="cards">
          {cards.map(card => (
            <article
              className="card"
              key={card.id}
              role="button"
              tabIndex="0"
              onClick={() => openCard(card)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') openCard(card)
              }}
            >
              {card.image ? (
                <img src={`${card.image}/low.png`} alt={card.name} loading="lazy" />
              ) : (
                <div className="card-placeholder">
                  <span className="no-image">NO IMAGE</span>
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

        {selectedCard && (
          <div className="modal-backdrop" onMouseDown={closeCard}>
            <section
              className="card-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`${selectedCard.name} card details`}
              onMouseDown={event => event.stopPropagation()}
            >
              <button className="modal-close" type="button" onClick={closeCard} aria-label="Close">×</button>

              {detailLoading ? (
                <p className="status">Loading details...</p>
              ) : (
                <div className="modal-layout">
                  <div className="modal-image">
                    {selectedCard.image ? (
                      <img src={`${selectedCard.image}/high.png`} alt={selectedCard.name} />
                    ) : (
                      <div className="card-placeholder modal-placeholder">
                        <span className="no-image">NO IMAGE</span>
                      </div>
                    )}
                  </div>

                  <div className="modal-details">
                    <h2>{selectedCard.name}</h2>
                    {selectedCard.detailError && <p className="error">{selectedCard.detailError}</p>}

                    <dl>
                      {[
                        ['Category', selectedCard.category],
                        ['Type', selectedCard.types?.join(', ')],
                        ['HP', selectedCard.hp],
                        ['Stage', selectedCard.stage],
                        ['Evolve From', selectedCard.evolveFrom],
                        ['Rarity', selectedCard.rarity],
                        ['Set', selectedCard.set?.name],
                        ['Illustrator', selectedCard.illustrator],
                        ['Card ID', selectedCard.id],
                        ['Local ID', selectedCard.localId],
                        ['Retreat', selectedCard.retreat],
                        ['Dex ID', selectedCard.dexId?.join(', ')],
                        ['Regulation Mark', selectedCard.regulationMark],
                      ].map(([label, value]) => value !== undefined && value !== null && value !== '' && (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>

                    {selectedCard.description && <p className="card-description">{selectedCard.description}</p>}
                    {selectedCard.effect && <p className="card-description">{selectedCard.effect}</p>}

                    {selectedCard.attacks?.length > 0 && (
                      <div className="detail-section">
                        <h3>Attacks</h3>
                        {selectedCard.attacks.map((attack, index) => (
                          <div className="detail-row" key={`${attack.name}-${index}`}>
                            <strong>{attack.name} {attack.damage && `— ${attack.damage}`}</strong>
                            {attack.effect && <p>{attack.effect}</p>}
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedCard.abilities?.length > 0 && (
                      <div className="detail-section">
                        <h3>Abilities</h3>
                        {selectedCard.abilities.map((ability, index) => (
                          <div className="detail-row" key={`${ability.name}-${index}`}>
                            <strong>{ability.name}</strong>
                            {ability.effect && <p>{ability.effect}</p>}
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedCard.weaknesses?.length > 0 && (
                      <p><strong>Weakness:</strong> {selectedCard.weaknesses.map(item => `${item.type} ${item.value}`).join(', ')}</p>
                    )}
                    {selectedCard.resistances?.length > 0 && (
                      <p><strong>Resistance:</strong> {selectedCard.resistances.map(item => `${item.type} ${item.value}`).join(', ')}</p>
                    )}
                    {selectedCard.rules?.length > 0 && (
                      <div className="detail-section">
                        <h3>Rules</h3>
                        {selectedCard.rules.map((rule, index) => <p key={index}>{rule}</p>)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </>
  )
}

export default App
