import { getStore } from "@netlify/blobs";

const STORE_NAME = "innoskin-snapshots";

export default async (req, context) => {
  const store = getStore(STORE_NAME);
  const url = new URL(req.url);
  const method = req.method;

  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  if (!context.clientContext?.user?.sub) {
    return new Response(JSON.stringify({ error: "Authentification requise" }), { status: 401, headers });
  }

  try {
    // GET : lister tous les snapshots (ou récupérer le dernier avec ?latest=1)
    if (method === "GET") {
      const id = url.searchParams.get("id");
      if (id) {
        const data = await store.get(id, { type: "json" });
        if (!data) return new Response(JSON.stringify({ error: "Introuvable" }), { status: 404, headers });
        return new Response(JSON.stringify(data), { status: 200, headers });
      }

      const { blobs } = await store.list();
      const all = await Promise.all(
        blobs.map(async (b) => {
          const item = await store.get(b.key, { type: "json" });
          return item || null;
        })
      );
      const sorted = all
        .filter(Boolean)
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

      if (url.searchParams.get("latest") === "1") {
        return new Response(JSON.stringify(sorted[0] || null), { status: 200, headers });
      }
      return new Response(JSON.stringify(sorted), { status: 200, headers });
    }

    // POST : enregistrer un nouveau snapshot
    if (method === "POST") {
      const snap = await req.json();
      if (!snap || !snap.id) {
        return new Response(JSON.stringify({ error: "ID manquant" }), { status: 400, headers });
      }
      await store.setJSON(snap.id, snap);
      return new Response(JSON.stringify({ ok: true, id: snap.id }), { status: 200, headers });
    }

    // DELETE : supprimer un snapshot (?id=...) ou tout vider (?all=1)
    if (method === "DELETE") {
      if (url.searchParams.get("all") === "1") {
        const { blobs } = await store.list();
        await Promise.all(blobs.map((b) => store.delete(b.key)));
        return new Response(JSON.stringify({ ok: true, cleared: true }), { status: 200, headers });
      }
      const id = url.searchParams.get("id");
      if (!id) {
        return new Response(JSON.stringify({ error: "ID manquant" }), { status: 400, headers });
      }
      await store.delete(id);
      return new Response(JSON.stringify({ ok: true, deleted: id }), { status: 200, headers });
    }

    return new Response(JSON.stringify({ error: "Méthode non autorisée" }), { status: 405, headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  }
};
