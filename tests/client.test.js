const assert = require('node:assert/strict');
const { test } = require('node:test');

const { Bot } = require('../dist');
const { createClient } = require('../dist/core/network/api');

test('createClient uses custom fetch from client options', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const client = createClient('token', {
    baseUrl: 'https://example.test/api/',
    fetch: customFetch,
  });

  const result = await client.call({
    method: 'me',
    options: {
      method: 'GET',
      query: { active: true, empty: null },
    },
  });

  assert.deepEqual(result, { status: 200, data: { ok: true } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/me?active=true');
  assert.equal(calls[0][1].method, 'GET');
  assert.equal(calls[0][1].headers.Authorization, 'token');
});

test('Bot passes custom fetch from client options to API calls', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ user_id: 1, username: 'proxy_bot', first_name: 'Proxy' }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  const info = await bot.api.getMyInfo();

  assert.equal(info.username, 'proxy_bot');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/me');
});

test('getVideoInfo substitutes video token into the request path', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({
      token: 'video-token-123',
      urls: { hls: 'https://cdn.example.test/hls' },
      width: 1920,
      height: 1080,
      duration: 60,
    }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  const details = await bot.api.getVideoInfo('video-token-123');

  assert.equal(details.token, 'video-token-123');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/videos/video-token-123');
});

test('editComment substitutes messageId into the path and keeps comment_id in query', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  await bot.api.editComment('msg-42', 'comm-7', 'updated text');

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/messages/msg-42/comments?comment_id=comm-7');
  assert.equal(calls[0][1].method, 'PUT');
  assert.deepEqual(JSON.parse(calls[0][1].body), { text: 'updated text' });
});

test('sendAction passes the mark_seen action to the request body', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  await bot.api.sendAction(10, 'mark_seen');

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/chats/10/actions');
  assert.equal(calls[0][1].method, 'POST');
  assert.deepEqual(JSON.parse(calls[0][1].body), { action: 'mark_seen' });
});


test('getMessages passes before and after as query parameters', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ messages: [] }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  await bot.api.getMessages(10, { before: 1000, after: 500 });

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/messages?chat_id=10&before=1000&after=500');
  assert.equal(calls[0][1].method, 'GET');
});

test('answerOnCallback passes disable_link_preview in query, not in body', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  await bot.api.answerOnCallback('cb-1', {
    message: { text: 'hi' },
    disable_link_preview: true,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/answers?callback_id=cb-1&disable_link_preview=true');
  assert.equal(calls[0][1].method, 'POST');
  assert.deepEqual(JSON.parse(calls[0][1].body), { message: { text: 'hi' } });
});

test('query parameters keep false values and drop only null and undefined', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const client = createClient('token', {
    baseUrl: 'https://example.test/api/',
    fetch: customFetch,
  });

  await client.call({
    method: 'chats/{chat_id}',
    options: {
      method: 'PATCH',
      path: { chat_id: 123 },
      query: { notify: false, skipped: null },
    },
  });

  assert.equal(calls[0][0], 'https://example.test/api/chats/123?notify=false');
});

test('query parameters drop empty strings but keep false and zero', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const client = createClient('token', {
    baseUrl: 'https://example.test/api/',
    fetch: customFetch,
  });

  await client.call({
    method: 'messages',
    options: {
      method: 'GET',
      query: { types: '', count: 0, enabled: false },
    },
  });

  assert.equal(calls[0][0], 'https://example.test/api/messages?count=0&enabled=false');
});

test('addChatAdmins sends only admins in the request body', async () => {
  const calls = [];
  const customFetch = async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'content-type': 'application/json' },
      status: 200,
    });
  };

  const bot = new Bot('token', {
    clientOptions: {
      baseUrl: 'https://example.test/api/',
      fetch: customFetch,
    },
  });

  await bot.api.addChatAdmins(1, [{ user_id: 34, permissions: ['write'] }]);

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.test/api/chats/1/members/admins');
  assert.deepEqual(JSON.parse(calls[0][1].body), {
    admins: [{ user_id: 34, permissions: ['write'] }],
  });
});
