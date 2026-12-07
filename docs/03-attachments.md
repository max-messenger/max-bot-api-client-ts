# `3` Отправка сообщений с вложениями
Для упрощения работы с вложениями существует класс `Attachment` с функцией `toJson`, которая возвращает отформатированный объект вложения. От этого класса наследуются классы всех типов вложений.

## Отправка файлов

### При помощи токена
Подходит для файлов, которые уже были загружены в Max:
```typescript
const image = new ImageAttachment({ token: 'existingImageToken' });
await ctx.reply('', { attachments: [image.toJson()] });

const video = new VideoAttachment({ token: 'existingVideoToken' });
await ctx.reply('', { attachments: [video.toJson()] });

const audio = new AudioAttachment({ token: 'existingAudioToken' });
await ctx.reply('', { attachments: [audio.toJson()] });

const file = new FileAttachment({ token: 'existingFileToken' });
await ctx.reply('', { attachments: [file.toJson()] });
```

### Загрузка новых файлов
Вы можете загрузить файлы на сервера Max, используя методы `ctx.api`:
- `uploadImage`
- `uploadVideo`
- `uploadAudio`
- `uploadFile`

> [!NOTE]
> Если при создании `Bot` передан `clientOptions.fetch`, он используется только
> для запросов Bot API. Он покрывает получение upload URL через `/uploads`, но
> не саму загрузку содержимого файла на этот URL. Фактическая загрузка
> выполняется через `StreamUploadClient` и отдельный транспорт на базе
> `http`/`https.request`.

Эти методы возвращают экземпляр класса `Attachment`.

```typescript
const image = await ctx.api.uploadImage({ source: '/path/to/image' });
await ctx.reply('Это фото загружено из файла', {
  attachments: [image.toJson()],
});
```

### При помощи ссылки
Пока что доступно только для изображений:
```typescript
const image = await ctx.api.uploadImage({ url: 'https://max.ru/s/img/big-logo.png' });
await ctx.reply('', { attachments: [image.toJson()] });
```

## Отправка других типов вложений
```typescript
const sticker = new StickerAttachment({ code: "stickerCode" });
await ctx.reply('', { attachments: [sticker.toJson()] });

const location = new LocationAttachment({ lon: 0, lat: 0 });
await ctx.reply('', { attachments: [location.toJson()] });

const share = new ShareAttachment({ url: "messagePublicUrl", token: "attachmentToken" });
await ctx.reply('', { attachments: [share.toJson()] });
```

## Чтение вложений из полученных сообщений

Входящие вложения доступны в теле сообщения — `ctx.message.body.attachments`. Для популярных типов в `Context` есть готовые хелперы:

```typescript
bot.on('message_created', (ctx) => {
  // Контакт из VCF-вложения (request_contact)
  const contact = ctx.contactInfo; // { tel?, fullName? } или undefined

  // Геолокация (request_geo_location)
  const location = ctx.location; // { latitude, longitude } или undefined

  // Стикер
  const sticker = ctx.sticker; // { width, height, url, code } или undefined
});
```

У аудиовложений может быть доступна транскрипция — распознанный текст голосового сообщения:

```typescript
bot.on('message_created', (ctx) => {
  const audio = ctx.message?.body.attachments?.find((a) => a.type === 'audio');
  if (audio?.type === 'audio' && audio.transcription) {
    console.log('Транскрипция:', audio.transcription);
  }
});
```

> ℹ️ Транскрипция доступна не для всех аудиовложений: обрабатывайте `transcription` равное `null` или `undefined`.

