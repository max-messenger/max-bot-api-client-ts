const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  Composer, Context, allOf, anyOf,
  messageCallback, messageEdited,
} = require('../dist');

const noop = () => Promise.resolve();

const messageContext = (text) => new Context({
  update_type: 'message_created',
  timestamp: 1,
  message: {
    body: { mid: 'mid', text },
    recipient: { chat_id: 10 },
    sender: { user_id: 20 },
  },
}, {});

test('hears treats string triggers as exact strings', async () => {
  const composer = new Composer();
  let calls = 0;
  composer.hears('a.b', () => { calls += 1; });

  await composer.middleware()(messageContext('axb'), noop);
  await composer.middleware()(messageContext('a.b'), noop);

  assert.equal(calls, 1);
});

test('command only matches text that starts with a slash', async () => {
  const composer = new Composer();
  let calls = 0;
  composer.command('ping', () => { calls += 1; });

  await composer.middleware()(messageContext('ping'), noop);
  await composer.middleware()(messageContext('/ping'), noop);

  assert.equal(calls, 1);
});

test('context-aware trigger receives the current context', async () => {
  const composer = new Composer();
  const ctx = messageContext('hello');
  let received;
  composer.hears((value, current) => {
    received = current;
    return /^hello$/.exec(value);
  }, () => undefined);

  await composer.middleware()(ctx, noop);
  assert.equal(received, ctx);
});

test('tap runs before the remaining chain and fork runs in parallel', async () => {
  const events = [];
  const tapped = Composer.tap(async () => { events.push('tap'); });
  await tapped({}, async () => { events.push('next'); });
  assert.deepEqual(events, ['tap', 'next']);

  let forkDone = false;
  const forked = Composer.fork(async () => {
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    forkDone = true;
  });
  await forked({}, noop);
  assert.equal(forkDone, true);
});

test('composer supports async branching, dispatch and error boundaries', async () => {
  const events = [];
  const branch = Composer.branch(
    async () => true,
    () => { events.push('yes'); },
    () => { events.push('no'); },
  );
  const dispatch = Composer.dispatch(
    async () => 'known',
    { known: () => { events.push('dispatched'); } },
  );
  const caught = Composer.catch(
    (error) => { events.push(error.message); },
    () => { throw new Error('caught'); },
  );

  await Composer.compose([branch, dispatch, caught])({}, noop);
  assert.deepEqual(events, ['yes']);

  await dispatch({}, noop);
  await caught({}, noop);
  assert.deepEqual(events, ['yes', 'dispatched', 'caught']);
});

test('a floating next() call is still awaited by the composer', async () => {
  // Middleware вызывает next() без await/return (см. #313). Нижестоящие обработчики
  // обязаны выполниться до разрешения цепочки — иначе пост-эффекты (session и др.)
  // сработают раньше, а ошибка уйдёт в unhandled rejection.
  const events = [];
  const floating = (ctx, next) => { next(); };
  const downstream = () => {
    events.push('downstream-start');
    return new Promise((resolve) => {
      setTimeout(() => { events.push('downstream-end'); resolve(); }, 5);
    });
  };

  await Composer.compose([floating, downstream])({}, noop);
  assert.deepEqual(events, ['downstream-start', 'downstream-end']);
});

test('an error from a floating next() chain propagates to the caller', async () => {
  const floating = (ctx, next) => { next(); };
  const throwing = () => { throw new Error('floating-failed'); };

  await assert.rejects(
    () => Composer.compose([floating, throwing])({}, noop),
    /floating-failed/,
  );
});

test('catch boundary still swallows an awaited downstream error', async () => {
  // Регрессия на проверку `!settled`: ошибку, которую `first` корректно дождался
  // и перехватил через catchMiddleware, повторно выбрасывать нельзя.
  let swallowed = false;
  const caught = Composer.catch(() => { swallowed = true; }, () => {
    throw new Error('handled');
  });

  await caught({}, noop);
  assert.equal(swallowed, true);
});

test('dispatch uses an explicit fallback for missing routes', async () => {
  const events = [];
  const dispatch = Composer.dispatch(
    async () => undefined,
    { known: () => { events.push('known'); } },
    () => { events.push('fallback'); },
  );

  await dispatch({}, noop);
  assert.deepEqual(events, ['fallback']);
});

test('dispatch applies a route state patch before the selected handler', async () => {
  const ctx = { state: {} };
  const dispatch = Composer.dispatch(
    () => ({ route: 'known', state: { accountId: 42 } }),
    {
      known: (current) => {
        assert.equal(current.state.accountId, 42);
      },
    },
  );

  await dispatch(ctx, noop);
});

test('dispatch ignores inherited routes and rejects prototype state keys', async () => {
  let fallback = false;
  await Composer.dispatch(
    () => 'toString',
    {},
    () => { fallback = true; },
  )({ state: {} }, noop);
  assert.equal(fallback, true);

  const unsafe = JSON.parse('{"__proto__":{"polluted":true}}');
  const dispatch = Composer.dispatch(
    () => ({ route: 'known', state: unsafe }),
    { known: () => undefined },
  );
  await assert.rejects(() => dispatch({ state: {} }, noop), /Unsafe context state key/);
  assert.equal({}.polluted, undefined);
});

test('filter combinators support update names and guards', () => {
  const edited = { update_type: 'message_edited', timestamp: 1, message: {} };
  assert.equal(anyOf(messageCallback, messageEdited)(edited), true);
  assert.equal(allOf('message_edited', messageEdited)(edited), true);
  assert.equal(allOf('message_created', messageEdited)(edited), false);
});

const incompleteMessageUpdates = [
  { update_type: 'message_created', timestamp: 1 },
  { update_type: 'message_created', timestamp: 1, message: {} },
  { update_type: 'message_created', timestamp: 1, message: { body: null } },
];

test('command and hears ignore incomplete message_created updates', async () => {
  // Сервер может прислать message_created без объекта message (см. #250 и #296).
  const hearsComposer = new Composer();
  let hearsCalls = 0;
  hearsComposer.hears(/.+/, () => { hearsCalls += 1; });
  const commandComposer = new Composer();
  let commandCalls = 0;
  commandComposer.command('ping', () => { commandCalls += 1; });

  const run = (composer, ctx) => composer.middleware()(ctx, noop);
  for (const update of incompleteMessageUpdates) {
    await run(hearsComposer, new Context(update, {}));
    await run(commandComposer, new Context(update, {}));
  }
  await run(hearsComposer, messageContext(null));
  await run(commandComposer, messageContext(null));

  assert.equal(hearsCalls, 0);
  assert.equal(commandCalls, 0);
});

test('bot_admin_permissions_changed update is dispatched by name', async () => {
  const composer = new Composer();
  const seen = [];
  composer.on('bot_admin_permissions_changed', (ctx) => {
    seen.push(ctx.update);
  });

  const update = {
    update_type: 'bot_admin_permissions_changed',
    timestamp: 123,
    chat_id: 10,
    user_id: 20,
    bot_id: 30,
    is_channel: false,
    is_admin: true,
    permissions: ['read_all_messages', 'write'],
  };
  await composer.middleware()(new Context(update, {}), noop);
  assert.deepEqual(seen, [update]);

  // Соседний тип события не должен попадать в этот обработчик.
  await composer.middleware()(new Context({
    update_type: 'bot_added',
    timestamp: 1,
    chat_id: 10,
    user: { user_id: 40 },
    is_channel: false,
  }, {}), noop);
  assert.equal(seen.length, 1);
});
