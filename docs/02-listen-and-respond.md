# `2` Прослушивание обновлений и реакция на них

После запуска бота Max начнёт отправлять вам обновления.
> Подробности обо всех обновлениях смотрите в [официальной документации](https://dev.max.ru/docs-api).

Max Bot API позволяет прослушивать эти обновления, например:
```typescript
// Обработчик начала диалога с ботом
bot.on('bot_started', (ctx) => {/* ... */});

// Обработчик новых сообщений
bot.on('message_created', (ctx) => {/* ... */});

// Обработчик добавления пользователя в беседу
bot.on('user_added', (ctx) => {/* ... */});

// Обработчик изменения прав бота-администратора
bot.on('bot_admin_permissions_changed', (ctx) => {/* ... */});
```
Вы можете использовать подсказки в редакторе кода, чтобы увидеть все доступные типы обновлений.

## Изменение прав бота-администратора

Событие `bot_admin_permissions_changed` приходит, когда бот-администратор получает или теряет права в групповом чате или канале:

```typescript
bot.on('bot_admin_permissions_changed', (ctx) => {
  const { user_id, bot_id, is_admin, permissions } = ctx.update;
  // user_id — кто изменил права, bot_id — кому они изменены
  console.log(`Права бота ${bot_id} изменены пользователем ${user_id}`);
  console.log(is_admin ? `Новые права: ${permissions?.join(', ')}` : 'Бот больше не администратор');
});
```

> ℹ️ Это событие пока доставляется только через Webhook. Чтобы его получать,
> подпишитесь на него при запуске: `bot.start({ mode: 'webhook', options: { allowedUpdates: ['bot_admin_permissions_changed'] } })`.

## Payload в `bot_started`

В обновлении `bot_started` приходит поле `payload` — строка, которую пользователь передал при запуске бота.
Чтобы задать её, добавьте параметр `start` к ссылке на бота (работает так же, как deep linking в Telegram):

```
https://max.ru/<имя_бота>?start=my-payload
```

Значение параметра `start` попадёт в `ctx.update.payload` обработчика `bot_started`
(до 128 символов; если параметр не указан, будет `null`):
```typescript
bot.on('bot_started', (ctx) => {
  const payload = ctx.update.payload; // 'my-payload' или null
});
```

## Получение сообщений
Вы можете подписаться на обновление `message_created`:
```typescript
bot.on('message_created', (ctx) => {
  const message = ctx.message; // полученное сообщение
});
```

Также можно запросить историю сообщений чата — например, для пагинации или загрузки старых сообщений. Параметры `before` и `after` задают точку, относительно которой возвращается история, а `count` — количество сообщений:
```typescript
// Последние 20 сообщений чата
const { messages } = await ctx.getMessages({ count: 20 });

// 50 сообщений после заданного сообщения (пагинация)
const older = await bot.api.getMessages(chatId, { after: 12345, count: 50 });
```
> ℹ️ Сообщения возвращаются в обратном порядке: последние — первыми в массиве.
> Подробности о параметрах — в [официальной документации](https://dev.max.ru/docs-api/methods/GET/messages/).

Или воспользоваться специальными методами:
```typescript
// Обработчик команды '/start'
bot.command('start', async (ctx) => {/* ... */});

// Сравнение текста сообщения со строкой или регулярным выраженим
bot.hears('hello', async (ctx) => {/* ... */});
bot.hears(/echo (.+)?/, async (ctx) => {/* ... */});

// Обработчик нажатия на callback-кнопку с указанным payload
bot.action('connect_wallet', async (ctx) => {/* ... */});
bot.action(/color:(.+)/, async (ctx) => {/* ... */});
```

## Отправка сообщений
Вы можете воспользоваться методами из `bot.api`:
```typescript
// Отправить сообщение пользователю с id=12345
await bot.api.sendMessageToUser(12345, "Привет!");
// Опционально вы можете передать дополнительные параметры
await bot.api.sendMessageToUser(12345, "Привет!", {/* доп. параметры */});

// Отправить сообщение в чат с id=54321
await bot.api.sendMessageToChat(54321, "Всем привет!");

// Получить отправленное сообщения
const message = await bot.api.sendMessageToUser(12345, "Привет!");
console.log(message.body.mid);
```
> ℹ️ Если Max Bot API ещё не поддерживает какой-то метод, то вы можете вызвать его через `ctx.api.raw`
> 
> Методы raw api имеют следующий формат:
> ```typescript
> ctx.api.raw.get('method', {/* параметры запроса */});
> ctx.api.raw.post('method', {/* параметры запроса */});
> ctx.api.raw.put('method', {/* параметры запроса */});
> ctx.api.raw.patch('method', {/* параметры запроса */});
> ctx.api.raw.delete('method', {/* параметры запроса */});
> 
> // Вызов метода редактирования чата с id=123
> await ctx.api.raw.patch('chats/{chat_id}', {
>   path: { chat_id: 123 }, // параметры ссылки
>   body: { title: 'New Title' }, // тело запроса
>   query: { notify: false }, // параметры поиска
> });
> ```

Или воспользоваться методом контекста `reply`:
```typescript
bot.hears('ping', async (ctx) => {
  // 'reply' — псевдоним метода 'ctx.api.sendMessageToChat' в этом же чате
  await ctx.reply('pong', {
    // 'link' прикрепляет оригинальное сообщение
    link: { type: 'reply', mid: ctx.message.body.mid },
  });
});
```

### Отмена отправки

Методы `sendMessageToChat` и `sendMessageToUser` поддерживают `AbortSignal` для отмены запроса. 
Это полезно, когда сервер долго обрабатывает вложение (`attachment.not.ready`) и вы хотите прервать ожидание:

```typescript
const controller = new AbortController();

// Отменить через 30 секунд
setTimeout(() => controller.abort(), 30_000);

await bot.api.sendMessageToChat(54321, 'Текст', {
  attachments: [image.toJson()],
  signal: controller.signal,
});
```

> ℹ️ При получении ошибки `attachment.not.ready` SDK автоматически повторяет
> запрос до 3-х раз с экспоненциальной задержкой (1 с, 2 с, 4 с).
> Если передан `signal`, повторы прекращаются при его отмене.

## Действия бота

Метод `sendAction` демонстрирует участникам чата, какие действия выполняет бот — например, «набирает сообщение» или «отправляет фото»:

```typescript
// Бот набирает сообщение — статус отобразится у собеседников
await ctx.sendAction('typing_on');

// Через bot.api для произвольного чата
await bot.api.sendAction(chatId, 'sending_photo');
```

Доступные действия:

- `typing_on` — бот набирает сообщение;
- `sending_photo` — бот отправляет фото;
- `sending_video` — бот отправляет видео;
- `sending_audio` — бот отправляет аудиофайл;
- `sending_file` — бот отправляет файл;
- `mark_seen` — бот помечает сообщения прочитанными.

> ℹ️ Действия работают только в групповых чатах и диалогах. Подробности — в [официальной документации](https://dev.max.ru/docs-api/methods/POST/chats/-chatId-/actions/).

## Форматирование сообщений
> Подробности про форматирование смотрите в [официальной документации](https://dev.max.ru/docs-api).

Вы можете отправлять сообщения, используя **жирный** или _курсивный_ текст, ссылки и многое другое. Есть два типа форматирования: `markdown` и `html`.
#### Markdown
```typescript
await bot.api.sendMessageToChat(
  12345,
  '**Привет!** _Добро пожаловать_ в [Max](https://dev.max.ru).',
  { format: 'markdown' },
);

// или используя метод reply

bot.hears('ping', async (ctx) => {
  await ctx.reply('**Привет!** _Добро пожаловать_ в [Max](https://dev.max.ru).', {
    // 'link' прикрепляет оригинальное сообщение
    link: { type: 'reply', mid: ctx.message.body.mid },
    format: 'markdown',
  });
});
```
#### HTML
```typescript
await bot.api.sendMessageToChat(
  12345,
  '<b>Привет!</b> <i>Добро пожаловать</i> в <a href="https://dev.max.ru">Max</a>.',
  { format: 'html' },
);

// или используя метод reply

bot.hears('ping', async (ctx) => {
  await ctx.reply('<b>Привет!</b> <i>Добро пожаловать</i> в <a href="https://dev.max.ru">Max</a>.', {
    // 'link' прикрепляет оригинальное сообщение
    link: { type: 'reply', mid: ctx.message.body.mid },
    format: 'html',
  });
});
```
