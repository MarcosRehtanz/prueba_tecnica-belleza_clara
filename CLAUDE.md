# Belleza Clara — guía para Claude Code

Las instrucciones del proyecto (estructura, comandos, reglas y convenciones) están en `AGENTS.md`, compartidas con cualquier agente:

@AGENTS.md

## Específico de Claude Code

- Configuración compartida en `.claude/settings.json`: permisos para lint, typecheck, tests y build, y lectura de `.env` bloqueada. La configuración personal va en `.claude/settings.local.json`, que no se versiona.
- Sin `Co-Authored-By: Claude` ni pie "Generated with Claude Code" en commits ni PRs.
- Si se usan subagentes, darles el contexto de `AGENTS.md` y verificar lo que devuelven antes de reportarlo como hecho.
