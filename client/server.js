import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHmac, timingSafeEqual } from 'node:crypto'

const envPath = join(process.cwd(), '.env')
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=\s*(.*)\s*$/)
    if (match && process.env[match[1].trim()] === undefined) {
      process.env[match[1].trim()] = match[2].replace(/^['"]|['"]$/g, '')
    }
  }
}

const PORT = Number(process.env.PORT || 8787)
const CLIENT_ID = process.env.DISCORD_CLIENT_ID || '1582079510952812596'
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || ''
const PUBLIC_URL = process.env.PUBLIC_URL || 'http://localhost:5173'
const REDIRECT_URI = process.env.DISCORD_REDIRECT_URI || `${PUBLIC_URL}/api/auth/discord/callback`

function signPayload(payload) {
  return createHmac('sha256', CLIENT_SECRET)
    .update(payload)
    .digest('base64url')
}

function createSessionCookie(profile) {
  const payload = Buffer.from(JSON.stringify(profile)).toString('base64url')
  const signature = signPayload(payload)
  return `discord_session=${payload}.${signature}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
}

function readSessionCookie(request) {
  const cookie = request.headers.cookie
  if (!cookie) return null

  const match = cookie.match(/(?:^|;\s*)discord_session=([^;]+)/)
  if (!match) return null

  const [payload, signature] = match[1].split('.')
  if (!payload || !signature) return null

  const expected = signPayload(payload)
  const givenBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)
  if (givenBuffer.length !== expectedBuffer.length || !timingSafeEqual(givenBuffer, expectedBuffer)) return null

  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(data))
}

function redirect(response, location) {
  response.writeHead(302, { Location: location })
  response.end()
}

function avatarUrl(profile) {
  if (profile.avatar) {
    const extension = profile.avatar.startsWith('a_') ? 'gif' : 'png'
    return `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.${extension}?size=128`
  }

  const defaultIndex = profile.discriminator && profile.discriminator !== '0'
    ? Number(profile.discriminator) % 5
    : Number((BigInt(profile.id) >> 22n) % 6n)
  return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`)

  if (url.pathname === '/api/auth/discord') {
    const params = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID || CLIENT_ID,
      redirect_uri: process.env.DISCORD_REDIRECT_URI || REDIRECT_URI,
      response_type: 'code',
      scope: 'identify',
      prompt: 'consent',
    })
    redirect(response, `https://discord.com/oauth2/authorize?${params}`)
    return
  }

  if (url.pathname === '/api/auth/discord/callback') {
    const code = url.searchParams.get('code')
    const oauthError = url.searchParams.get('error')
    if (oauthError) {
      redirect(response, `${process.env.PUBLIC_URL || 'http://localhost:5173'}/?auth=denied`)
      return
    }
    if (!code) {
      redirect(response, `${process.env.PUBLIC_URL || 'http://localhost:5173'}/?auth=error`)
      return
    }

    const secret = process.env.DISCORD_CLIENT_SECRET
    if (!secret || secret === 'replace_with_your_new_discord_client_secret') {
      redirect(response, `${process.env.PUBLIC_URL || 'http://localhost:5173'}/?auth=missing-secret`)
      return
    }

    try {
      const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.DISCORD_CLIENT_ID || CLIENT_ID,
          client_secret: secret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: process.env.DISCORD_REDIRECT_URI || REDIRECT_URI,
        }),
      })

      if (!tokenResponse.ok) throw new Error('Discord token exchange failed')
      const tokens = await tokenResponse.json()

      const userResponse = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      })
      if (!userResponse.ok) throw new Error('Discord profile lookup failed')

      const profile = await userResponse.json()
      const publicProfile = {
        id: profile.id,
        username: profile.global_name || profile.username,
        avatarUrl: avatarUrl(profile),
      }

      response.writeHead(302, {
        Location: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/?auth=success`,
        'Set-Cookie': createSessionCookie(publicProfile),
      })
      response.end()
    } catch (error) {
      console.error('Discord OAuth callback failed:', error.message)
      redirect(response, `${process.env.PUBLIC_URL || 'http://localhost:5173'}/?auth=error`)
    }
    return
  }

  if (url.pathname === '/api/auth/me') {
    sendJson(response, 200, { user: readSessionCookie(request) })
    return
  }

  if (url.pathname === '/api/auth/logout') {
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Set-Cookie': 'discord_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0',
    })
    response.end(JSON.stringify({ success: true }))
    return
  }

  sendJson(response, 404, { error: 'Not found' })
})

server.listen(PORT, () => {
  console.log(`Discord auth server running at http://localhost:${PORT}`)
})