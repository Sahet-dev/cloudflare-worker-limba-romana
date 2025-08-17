export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		const objectPath = url.pathname.replace(/^\/+/, '');

		// Base CORS headers
		const corsHeaders = {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, OPTIONS",
			"Access-Control-Allow-Headers": "Range, Content-Type, Origin",
			"Access-Control-Max-Age": "86400"
		};

		// Handle CORS preflight
		if (request.method === "OPTIONS") {
			return new Response(null, {
				status: 204,
				headers: corsHeaders
			});
		}

		// Handle range requests
		const rangeHeader = request.headers.get("Range");
		let options = {};
		let start, end;

		if (rangeHeader) {
			const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
			if (match) {
				start = match[1] ? parseInt(match[1], 10) : 0;
				end = match[2] ? parseInt(match[2], 10) : undefined;

				options.range = end !== undefined
					? { offset: start, length: end - start + 1 }
					: { offset: start };
			}
		}

		// Fetch object from R2
		const object = await env.R2_BUCKET.get(objectPath, options);

		if (!object) {
			return new Response("Not found", {
				status: 404,
				headers: corsHeaders
			});
		}

		// Construct full response headers
		const headers = new Headers(corsHeaders);
		headers.set("Content-Type", object.httpMetadata?.contentType || "video/mp4");
		headers.set("Accept-Ranges", "bytes");
		headers.set("Cache-Control", "no-store");

		if (object.range) {
			// It's a partial content request (206)
			const rangeEnd = object.range.end ?? (object.range.offset + object.range.length - 1);
			headers.set("Content-Range", `bytes ${object.range.offset}-${rangeEnd}/${object.size}`);
			headers.set("Content-Length", (rangeEnd - object.range.offset + 1).toString());

			return new Response(object.body, {
				status: 206,
				headers
			});
		}

		// Full content (200)
		headers.set("Content-Length", object.size.toString());

		return new Response(object.body, {
			status: 200,
			headers
		});
	}
};
