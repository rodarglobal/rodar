# RODAR (monorepo)

**O RODAR é uma plataforma com um agente de voz com IA que conecta motorista, recebedor e a central de operações da transportadora (CCO), para que o caminhão não fique parado de graça.**

Este repositório junta, num só lugar, os quatro repositórios do projeto para a submissão ao Hack Brasil 2026. Cada pasta é o repositório original inteiro, **com todo o histórico de commits preservado** (importado com `git subtree`, sem squash). Os repositórios separados continuam existindo e são a origem de cada pasta.

| Pasta | Papel | Repositório original |
|---|---|---|
| [`rodar-web/`](rodar-web) · **comece por aqui** | site público, painel do CCO e demo do app no navegador | [rodarglobal/rodar-web](https://github.com/rodarglobal/rodar-web) |
| [`rodar-backend/`](rodar-backend) | API, agente de voz (LiveKit), regras de estadia e escalonamento, telefonia e infra AWS | [rodarglobal/rodar-backend](https://github.com/rodarglobal/rodar-backend) |
| [`rodar-mobile/`](rodar-mobile) | app nativo do motorista (Android, Expo + React Native) | [rodarglobal/rodar-mobile](https://github.com/rodarglobal/rodar-mobile) |
| [`rodar-keycloak/`](rodar-keycloak) · auxiliar, protótipo pendente | login OIDC (SSO) e base dos tenants | [rodarglobal/rodar-keycloak](https://github.com/rodarglobal/rodar-keycloak) |

As pastas têm os mesmos nomes dos repositórios, então os caminhos relativos entre eles (por exemplo `../rodar-backend`) continuam funcionando aqui dentro. Como rodar cada parte está no README de cada pasta.

## Links no ar

| O quê | Link |
|---|---|
| **Vídeo de apresentação** | [▶️ Assistir no YouTube](https://youtu.be/1K5iVs-vpV0) |
| **Landing page** | [rodar-web-beta.vercel.app/home](https://rodar-web-beta.vercel.app/home) |
| **Demo do app mobile, com voz** | [rodar-web-beta.vercel.app/dashboard/mobile-demo](https://rodar-web-beta.vercel.app/dashboard/mobile-demo) |
| **Painel do CCO (DEMO / LIVE)** | [rodar-web-beta.vercel.app/dashboard](https://rodar-web-beta.vercel.app/dashboard) |
| **Backend em produção** | [d3fy4m7zwukr3x.cloudfront.net/docs](https://d3fy4m7zwukr3x.cloudfront.net/docs) |

O guia completo para o júri (o que esperar de cada link, o que é simulado, testes e segurança) está no [README do rodar-web](rodar-web/README.md#comece-por-aqui).

## Licença

[MIT](LICENSE), a mesma de cada repositório.
