# Запуск jacochef-next в Docker

Проект поддерживает development-запуск с HMR и production-сборку Next.js в
режиме `standalone`. По умолчанию фронтенд доступен на `http://localhost:3000`,
а Laravel API ожидается на `http://localhost:8080`.

## Development

Для карт укажите в файле `.env.local` в корне проекта два публичных ключа
`NEXT_PUBLIC_YANDEX_MAPS_API_KEY` (JavaScript API и Геокодер) и
`NEXT_PUBLIC_YANDEX_SUGGEST_API_KEY` (Геосаджест). Next.js прочитает их
из подключённой папки проекта. После замены перезапустите сервер разработки.

При первом запуске скопируйте шаблон параметров Docker и запустите контейнер.

```bash
cp -n .env.docker.example .env.docker.local
docker compose --env-file .env.docker.local up -d --build
docker compose ps
```

Исходники подключаются в контейнер через bind mount, а `node_modules` хранится
в отдельном Docker volume. Изменения кода применяются через HMR.

Полезные команды:

```bash
docker compose logs -f frontend
docker compose exec frontend npm run build
docker compose down
docker compose down -v
```

Если Laravel запущен не на порту `8080`, измените в `.env.docker.local`.

```dotenv
DOCKER_NEXT_PUBLIC_API_URL=http://localhost:8080/api
BACKEND_HTTP=http://host.docker.internal:8000
```

`NEXT_PUBLIC_API_URL` используется браузером, поэтому адрес должен быть доступен
с компьютера пользователя. `BACKEND_HTTP` используется серверным API proxy
внутри контейнера; `localhost` в нём указывал бы на сам frontend-контейнер.

## Production

Для локальной сборки через `compose.prod.yaml` заполните оба ключа Яндекса
в `.env.production.local` или передайте их через окружение. Файлы `.env*.local`
исключены из Git. В отслеживаемый `.env.production` ключи не добавляйте.

Next.js встраивает значения `NEXT_PUBLIC_*` в браузерный код при сборке.
Используйте только публичные ключи. После замены задайте новый `IMAGE_TAG`
и пересоберите образ.

```bash
docker compose --env-file .env.production.local -f compose.prod.yaml build --pull
docker compose --env-file .env.production.local -f compose.prod.yaml up -d
docker compose --env-file .env.production.local -f compose.prod.yaml ps
```

Пример `.env.production.local` для локальной сборки приведён ниже.

```dotenv
NEXT_PUBLIC_API_URL=https://apichef2.jacochef.ru/api
NEXT_PUBLIC_SMARTCAPTCHA_CLIENT_KEY=
NEXT_PUBLIC_YANDEX_MAPS_API_KEY=
NEXT_PUBLIC_YANDEX_SUGGEST_API_KEY=
MUI_STYLE_ENGINE=sc
BACKEND_HTTP=http://host.docker.internal:8080
FRONTEND_HTTP_BIND=127.0.0.1
FRONTEND_HTTP_PORT=3000
IMAGE_TAG=2026-08-25.1
```

Production-контейнер запускается от непривилегированного пользователя `node` и
содержит только standalone server, статические файлы и `public`. TLS и домен
настраиваются во внешнем reverse proxy.
