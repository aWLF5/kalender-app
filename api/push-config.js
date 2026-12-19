export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method_not_allowed' })
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY || null

  return res.status(200).json({
    publicKey,
    configured: Boolean(
      publicKey &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.QSTASH_TOKEN &&
      process.env.PUSH_SEND_TOKEN &&
      process.env.QSTASH_CURRENT_SIGNING_KEY &&
      process.env.QSTASH_NEXT_SIGNING_KEY
    ),
  })
}
