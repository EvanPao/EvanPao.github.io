// Accès YouTube publics et officiels, sans clé : flux RSS de playlist et oEmbed.
const UA = { 'user-agent': 'Mozilla/5.0 (Echo personal player)' };

function decode(s) { return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }

async function readFeed(listId) {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(listId)}`, { headers: UA });
  if (!r.ok) return { ok: false, status: r.status, title: null, author: null, videos: [] };
  const xml = await r.text();
  const head = xml.split('<entry>')[0];
  const title = (head.match(/<title>([^<]*)<\/title>/) || [])[1];
  const author = (head.match(/<author>\s*<name>([^<]*)<\/name>/) || [])[1];
  const videos = xml.split('<entry>').slice(1).map(e => ({
    id: (e.match(/<yt:videoId>([^<]*)/) || [])[1],
    title: decode((e.match(/<title>([^<]*)/) || [])[1] || ''),
    author: decode((e.match(/<name>([^<]*)/) || [])[1] || ''),
  })).filter(v => v.id);
  return { ok: true, title: title ? decode(title) : null, author: author ? decode(author) : null, videos };
}

async function oembed(videoId) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)}`, { headers: UA });
    if (!r.ok) return null; return await r.json();
  } catch { return null; }
}

module.exports = { readFeed, oembed };
