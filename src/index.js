// export default {
// 	async fetch(request, env, ctx) {
// 		const url = new URL(request.url);
//
// 		// Normalize path
// 		const objectPath = url.pathname.replace(/^\/+/, '').replace(/\/{2,}/g, '/');
// 		console.log("Looking for objectPath:", objectPath);
//
// 		// Try to fetch from R2 directly using binding
// 		const object = await env.R2_BUCKET.get(objectPath);
// 		if (!object) {
// 			console.error("Object not found in R2:", objectPath);
// 			return new Response("R2 File Not Found", { status: 404 });
// 		}
//
// 		const headers = new Headers();
// 		headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream");
// 		headers.set("Cache-Control", "public, max-age=2592000");
//
// 		const response = new Response(object.body, { headers });
// 		ctx.waitUntil(caches.default.put(request, response.clone()));
//
// 		return response;
// 	}
// }



export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);

		// Get client IP
		const ip = request.headers.get("CF-Connecting-IP");
		const now = Date.now();
		const key = `ratelimit:${ip}`;

		// Check last request time from KV
		const lastRequest = await env.RATE_LIMIT_KV.get(key);
		if (lastRequest && now - Number(lastRequest) < 5000) {
			return new Response("Too many requests. Try again later.", { status: 429 });
		}

		// Update request time in KV with 10-second TTL
		await env.RATE_LIMIT_KV.put(key, now.toString(), {
			expirationTtl: 60, // auto-cleanup
		});

		// === Your original Worker logic ===

		const objectPath = url.pathname.replace(/^\/+/, '').replace(/\/{2,}/g, '/');
		console.log("Looking for objectPath:", objectPath);

		const object = await env.R2_BUCKET.get(objectPath);
		if (!object) {
			console.error("Object not found in R2:", objectPath);
			return new Response("R2 File Not Found", { status: 404 });
		}

		const headers = new Headers();
		headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream");
		headers.set("Cache-Control", "public, max-age=2592000");

		const response = new Response(object.body, { headers });
		ctx.waitUntil(caches.default.put(request, response.clone()));

		return response;
	}
}
