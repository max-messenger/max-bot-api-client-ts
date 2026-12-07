# `4` Клавиатура
Для упрощения работы с клавиатурой вы можете использовать KeyboardBuilder.

```typescript
const keyboard = Keyboard.inlineKeyboard([
  // 1-я строка с 3-мя кнопками
  [
    Keyboard.button.callback('default', 'color:default'),
    Keyboard.button.callback('positive', 'color:positive'),
    Keyboard.button.callback('negative', 'color:negative'),
  ], 
  // 2-я строка с 1-й кнопкой
  [Keyboard.button.link('Открыть Max', 'https://max.ru')],
]);
```
### Типы кнопок

#### Callback
```typescript
button.callback(text: string, payload: string);
```
Добавляет callback-кнопку. При нажатии на неё сервер Max отправляет обновление `message_callback`.

#### Link
```typescript
button.link(text: string, url: string);
```
Добавляет кнопку-ссылку. При нажатии на неё пользователю будет предложено открыть ссылку в новой вкладке.

#### RequestContact
```typescript
button.requestContact(text: string);
```
Добавляет кнопку запроса контакта. При нажатии на неё боту будет отправлено сообщение с номером телефона, полным именем и почтой пользователя во вложении в формате `VCF`.

#### RequestGeoLocation
```typescript
button.requestGeoLocation(text: string, extra?: { quick?: boolean });
```
Добавляет кнопку запроса геолокации. При нажатии на неё боту будет отправлено сообщение с геолокацией, которую укажет пользователь.

#### OpenApp
```typescript
button.openApp(text: string, webApp: string, contactId?: number, payload?: string);
```
Добавляет кнопку для запуска мини-приложения. При нажатии на неё откроется окно с мини-приложением бота, ссылка на которого указана в параметре webApp.

## Обработка нажатий

При нажатии на callback-кнопку сервер Max отправляет обновление `message_callback`. Подпишитесь на него с помощью `bot.action` — обработчик сработает при совпадении `payload` кнопки:

```typescript
bot.action('color:default', async (ctx) => {
  // payload нажатой кнопки доступен через ctx.callback
  console.log(ctx.callback?.payload);
});
```

## Ответ на нажатие

Метод `ctx.answerOnCallback` отправляет ответ на нажатие: обновлённое сообщение с кнопкой и/или одноразовое уведомление для пользователя:

```typescript
bot.action('color:default', async (ctx) => {
  await ctx.answerOnCallback({
    // Новое сообщение, которое заменит то, где была нажата кнопка
    message: { text: 'Вы выбрали цвет: default' },
    // Короткое уведомление, которое увидит пользователь
    notification: 'Цвет выбран',
    // Отключить предпросмотр ссылок в сообщении
    disable_link_preview: true,
  });
});
```

> ℹ️ В один диалог, групповой чат или канал можно отправлять не более двух ответов в секунду.
> Подробности — в [официальной документации](https://dev.max.ru/docs-api/methods/POST/answers/).
