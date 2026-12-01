const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  ScenarioEngine,
  MemorySessionStore,
  defineScenario,
  session,
  transition,
} = require('../dist');

const noop = () => Promise.resolve();

const createRuntime = (options = {}) => {
  const store = new MemorySessionStore();
  const sessions = session({
    store,
    getSessionKey: (ctx) => ctx.key,
  });
  const scenarios = new ScenarioEngine(options);
  const run = (ctx, next = noop) => {
    return sessions(ctx, () => scenarios.middleware()(ctx, next));
  };
  return { scenarios, run, store };
};

test('scenario uses named steps stored in session', async () => {
  const events = [];
  const registration = defineScenario()({
    id: 'registration',
    initialStep: 'ask-name',
    createData: () => ({ name: '' }),
    steps: {
      'ask-name': ({ ctx }) => {
        events.push('ask-name');
        ctx.prompt = 'name';
        return transition.goto('read-name');
      },
      'read-name': ({ ctx }) => {
        // Бизнес-операция выполняется до complete, поэтому при ошибке шаг останется активным.
        events.push(`save:${ctx.text}`);
        return transition.complete();
      },
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(registration);

  const first = { key: 'user' };
  await run(first, () => first.scenario.start(registration));
  assert.equal(first.prompt, 'name');
  assert.equal(store.get('user').scenario.step, 'read-name');

  await run({ key: 'user', text: 'Иван' });
  assert.equal(store.get('user').scenario, undefined);
  assert.deepEqual(events, ['ask-name', 'save:Иван']);
});

test('stay persists a data patch without changing the named step', async () => {
  const flow = defineScenario()({
    id: 'attempts',
    initialStep: 'validate',
    createData: () => ({ attempts: 0 }),
    steps: {
      validate: ({ data }) => transition.stay({ attempts: data.attempts + 1 }),
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(flow);

  const ctx = { key: 'user' };
  await run(ctx, () => ctx.scenario.start(flow));
  assert.deepEqual(store.get('user').scenario, {
    id: 'attempts', step: 'validate', data: { attempts: 1 }, expiresAt: undefined,
  });
});

test('failed final step leaves scenario available for retry', async () => {
  let saves = 0;
  const flow = defineScenario()({
    id: 'reliable',
    initialStep: 'prepare',
    createData: () => ({ orderId: 'order-1' }),
    steps: {
      prepare: () => transition.goto('save'),
      save: ({ ctx }) => {
        saves += 1;
        if (ctx.fail) throw new Error('database unavailable');
        return transition.complete();
      },
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(flow);

  const first = { key: 'user' };
  await run(first, () => first.scenario.start(flow));
  await assert.rejects(() => run({ key: 'user', fail: true }), /database unavailable/);
  assert.equal(store.get('user').scenario.step, 'save');

  await run({ key: 'user', fail: false });
  assert.equal(store.get('user').scenario, undefined);
  assert.equal(saves, 2);
});

test('another definition with the same id is rejected before state is written', async () => {
  const original = defineScenario()({
    id: 'duplicate', initialStep: 'one', createData: () => ({}),
    steps: { one: () => transition.stay() },
  });
  const replacement = defineScenario()({
    id: 'duplicate', initialStep: 'two', createData: () => ({}),
    steps: { two: () => transition.stay() },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(original);
  const ctx = { key: 'user' };

  await assert.rejects(
    () => run(ctx, () => ctx.scenario.start(replacement)),
    /another definition/,
  );
  assert.equal(store.get('user').scenario, undefined);
});

test('expired scenario is removed and does not consume the update', async () => {
  let now = 100;
  let downstream = false;
  const flow = defineScenario()({
    id: 'short', initialStep: 'wait', idleTimeoutMs: 10, createData: () => ({}),
    steps: { wait: () => transition.stay() },
  });
  const { scenarios, run, store } = createRuntime({ now: () => now });
  scenarios.register(flow);
  const first = { key: 'user' };
  await run(first, () => first.scenario.start(flow));

  now = 111;
  await run({ key: 'user' }, async () => { downstream = true; });
  assert.equal(downstream, true);
  assert.equal(store.get('user').scenario, undefined);
});

test('interceptor handles cancellation before the current step', async () => {
  let calls = 0;
  const flow = defineScenario()({
    id: 'cancellable', initialStep: 'wait', createData: () => ({}),
    intercept: ({ ctx }) => ctx.cancel ? transition.cancel() : undefined,
    steps: {
      wait: () => { calls += 1; return transition.stay(); },
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(flow);
  const first = { key: 'user' };
  await run(first, () => first.scenario.start(flow));
  await run({ key: 'user', cancel: true });

  assert.equal(calls, 1);
  assert.equal(store.get('user').scenario, undefined);
});

test('split middleware lets global commands run before scenario interception', async () => {
  let stepCalls = 0;
  const flow = defineScenario()({
    id: 'global-command', initialStep: 'prepare', createData: () => ({}),
    steps: {
      prepare: () => transition.goto('wait'),
      wait: () => { stepCalls += 1; return transition.stay(); },
    },
  });
  const store = new MemorySessionStore();
  const sessions = session({
    store,
    getSessionKey: (ctx) => ctx.key,
  });
  const scenarios = new ScenarioEngine();
  scenarios.register(flow);

  const run = (ctx, globalMiddleware) => sessions(ctx, () => {
    return scenarios.controllerMiddleware()(ctx, () => {
      return globalMiddleware(ctx, () => scenarios.interceptMiddleware()(ctx, noop));
    });
  });

  const first = { key: 'user' };
  await run(first, (ctx) => ctx.scenario.start(flow));
  assert.equal(store.get('user').scenario.step, 'wait');

  const cancel = { key: 'user', command: 'cancel' };
  await run(cancel, async (ctx, next) => {
    assert.equal(ctx.scenario.current, 'global-command');
    if (ctx.command !== 'cancel') return next();
    assert.equal(ctx.scenario.cancel(), true);
    return undefined;
  });

  assert.equal(stepCalls, 0);
  assert.equal(store.get('user').scenario, undefined);
  assert.equal(cancel.scenario.active, false);
  assert.equal(cancel.scenario.current, undefined);
  assert.equal(cancel.scenario.cancel(), false);
});

test('session serialization protects concurrent scenario updates locally', async () => {
  const delay = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const flow = defineScenario()({
    id: 'counter', initialStep: 'prepare', createData: () => ({ count: 0 }),
    steps: {
      prepare: () => transition.goto('increment'),
      increment: async ({ ctx, data }) => {
        const count = data.count;
        await delay(ctx.wait);
        return transition.stay({ count: count + 1 });
      },
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(flow);
  const first = { key: 'user' };
  await run(first, () => first.scenario.start(flow));

  await Promise.all([
    run({ key: 'user', wait: 10 }),
    run({ key: 'user', wait: 0 }),
  ]);
  assert.equal(store.get('user').scenario.data.count, 2);
});

test('definition validation rejects unknown initial steps', () => {
  const invalid = defineScenario()({
    id: 'invalid', initialStep: 'missing',
    steps: { actual: () => transition.complete() },
  });
  assert.throws(() => new ScenarioEngine().register(invalid), /no initial step/);
});

test('definition validation does not accept inherited step names', () => {
  const invalid = defineScenario()({
    id: 'inherited', initialStep: 'toString', steps: {},
  });
  assert.throws(() => new ScenarioEngine().register(invalid), /no initial step/);
});

test('startById launches a registered scenario by id', async () => {
  const flow = defineScenario()({
    id: 'greeting',
    initialStep: 'ask',
    createData: () => ({ asked: false }),
    steps: {
      ask: ({ ctx }) => {
        ctx.prompt = 'ask';
        return transition.goto('read');
      },
      read: () => transition.complete(),
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(flow);

  assert.ok(scenarios.has('greeting'));
  assert.equal(scenarios.get('greeting')?.id, 'greeting');
  assert.deepEqual(scenarios.ids(), ['greeting']);

  const ctx = { key: 'user' };
  await run(ctx, () => ctx.scenario.startById('greeting'));
  assert.equal(ctx.prompt, 'ask');
  assert.equal(store.get('user').scenario.step, 'read');

  await assert.rejects(
    run({ key: 'other' }, () => ctx.scenario.startById('missing')),
    /is not registered/,
  );
});

test('switchTo cancels the active scenario and starts another one', async () => {
  const first = defineScenario()({
    id: 'first',
    initialStep: 'only',
    createData: () => ({ name: 'first' }),
    steps: { only: () => transition.stay() },
  });
  const second = defineScenario()({
    id: 'second',
    initialStep: 'only',
    createData: () => ({ name: 'second' }),
    steps: { only: () => transition.stay() },
  });
  const switcher = defineScenario()({
    id: 'switcher',
    initialStep: 'only',
    createData: () => ({ name: 'first' }),
    steps: {
      only: async ({ ctx }) => {
        await ctx.scenario.switchTo('second');
        return transition.stay();
      },
    },
  });
  const { scenarios, run, store } = createRuntime();
  scenarios.register(switcher);
  scenarios.register(second);

  const ctx = { key: 'user' };
  await run(ctx, () => ctx.scenario.start(switcher));
  // Переход исходного шага не должен перезаписать запущенный через switchTo сценарий.
  assert.equal(store.get('user').scenario.id, 'second');
  assert.deepEqual(store.get('user').scenario.data, { name: 'second' });
});
