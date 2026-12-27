// Every route of docs/api.md, and the page of each fish with its picture, as one Vercel Function: vercel.json rewrites
// every address under /api, `/fish/{number}` and its picture in each language here, so they share one instance:
// production keeps one warm, and a preview one memory store
// ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)). The table: server/router.ts. The `fetch` export takes
// every method Vercel passes on (https://vercel.com/docs/functions/functions-api-reference#fetch-web-standard), so the
// router answers 405 with `Allow` itself, as the local API does.
import { answerFishPage, fishAsked } from '../server/fish-page.ts';
import { answer } from '../server/router.ts';

export default {
    // The request alone: Vercel may pass a context second, which is not the router's settings
    fetch(request: Request): Promise<Response> {
        const asked = fishAsked(new URL(request.url).pathname);
        return asked ? answerFishPage(request, asked) : answer(request);
    }
};
