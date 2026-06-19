# predictmind-strategy-service

PredictMind **strategy** microservice - Strategy generation, library and ranking.

Part of the PredictMind platform (microservices architecture). Product and
architecture documentation lives in the private
[`predictmind/app`](https://github.com/predictmind/app) repository.

## Tech stack

- NestJS + TypeScript
- Default port: `3005` (overridable via `PORT`)
- Routed through the API gateway under `/api/v1/strategy`

## Getting started

```bash
npm install
npm run start:dev
```

Health check: `GET /api/v1/health`.

## Docker

```bash
docker build -t predictmind-strategy-service .
docker run -p 3005:3005 predictmind-strategy-service
```

## Quality & security

CI (lint + test + build), CodeQL code scanning, and Dependabot run on every push and PR.

## License

Proprietary - (c) PredictMind. All rights reserved.