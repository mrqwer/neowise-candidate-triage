# Candidate triage

AI-помощник для входящих заявок: по тексту заявки возвращает тему (`delivery`, `pricing`, `other`) и черновик ответа.

## Запуск

Нужен Node.js 20+. Зависимостей нет.

```sh
node server.mjs
```

Откройте http://127.0.0.1:3000. Порт задаётся через `PORT`.

## API

`POST /api/triage` с телом `{"text": "..."}`:

- `200 {"status":"ready","topic":"…","draft":"…"}` — модель ответила корректно;
- `200 {"status":"manual_review","topic":null,"draft":null}` — таймаут (300 мс), ошибка модели или неподходящий ответ;
- `400 {"status":"invalid_input"}` — пустой, отсутствующий, нестроковый `text` или битый JSON.

## Тесты

```sh
node --test
```

Имитатор модели (`mock-ai.mjs`) включает сценарии сбоя метками `[timeout]`, `[error]`, `[bad-json]`, `[bad-topic]`, `[empty-draft]` в тексте заявки.
