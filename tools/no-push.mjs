import { registerHooks } from 'node:module';
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (!url.endsWith('/playerbedend.js')) return result;
    return { ...result, source: String(result.source).replace('aside(); me.sink', 'me.sink') };
  }
});
