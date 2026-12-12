export const MAGPIE_COMMAND_SCOPED_FLAG_HELP: Record<string, Record<string, string>> = {
  'magpie provider add': {
    target:
      '--target <id|name>     Preset vendor ID or custom provider name; also accepted positionally',
    url: '--url <url>            Base URL for a custom provider endpoint',
    endpoint: '--endpoint <kind>      Custom API format: url, anthropic, responses, or gemini',
    id: '--id <id>              Explicit provider ID slug',
    name: '--name <name>          Display name for the provider',
    models: '--models <m1,m2>       Comma-separated model IDs for a custom provider',
    'key-stdin': '--key-stdin            Read the API key from stdin instead of argv'
  },
  'magpie provider enable': {
    id: '--id <id>              Provider ID; also accepted positionally'
  },
  'magpie provider disable': {
    id: '--id <id>              Provider ID; also accepted positionally'
  },
  'magpie provider key': {
    id: '--id <id>              Provider ID whose key is updated from stdin; also accepted positionally'
  },
  'magpie provider test': {
    id: '--id <id>              Provider ID to test; also accepted positionally'
  },
  'magpie provider rm': {
    id: '--id <id>              Provider ID to remove; also accepted positionally'
  },
  'magpie group show': {
    id: '--id <id>              Routing group ID; also accepted positionally'
  },
  'magpie group add': {
    name: '--name <name>          Display name for the new routing group; also accepted positionally',
    models: '--models <m1,m2>       Comma-separated member model IDs',
    routing:
      '--routing <strategy>   Routing strategy (smart, order, rotate, usage, pace, weight, ...)',
    stays: '--stays <mode>         Session stickiness: auto, session, turn, off, or strict'
  },
  'magpie group set': {
    id: '--id <id>              Routing group ID; also accepted positionally',
    name: '--name <name>          New group name',
    models: '--models <m1,m2>       Replacement comma-separated member model list',
    routing: '--routing <strategy>   Routing strategy',
    stays: '--stays <mode>         Session stickiness mode',
    note: '--note <text>          Group note (pass empty string to clear)',
    pick: '--pick <model>         Pin a manual routing choice'
  },
  'magpie group rm': {
    id: '--id <id>              Routing group ID to remove or hide; also accepted positionally'
  },
  'magpie group restore': {
    id: '--id <id>              Hidden auto group ID to restore; also accepted positionally'
  },
  'magpie group rule add': {
    group: '--group <id>           Routing group ID; also accepted positionally',
    use: '--use <m1,m2>          Target model(s) for matching turns',
    'use-effort':
      '--use-effort <level>   Reasoning effort override: none, minimal, low, medium, high, xhigh, max',
    tokens: '--tokens <n>           Minimum request size threshold (e.g. 200k)',
    images: '--images               Match turns that include images',
    effort:
      '--effort <level>       Match minimum requested effort (on, low, medium, high, xhigh, max)',
    agents: '--agents <a,b>         Restrict rule to specific agent names',
    intent: '--intent <text>        Natural-language intent description for classifier matching',
    compact: '--compact              Match conversation compaction turns',
    time: '--time <HH:MM-HH:MM>   Match turns starting in this time window',
    days: '--days <days>          Match days of week (e.g. mon-fri)',
    tz: '--tz <zone>            IANA timezone for time/day conditions'
  },
  'magpie group rule rm': {
    group: '--group <id>           Routing group ID; also accepted positionally',
    index: '--index <n>            1-based rule index to remove; also accepted positionally'
  },
  'magpie group rule mv': {
    group: '--group <id>           Routing group ID; also accepted positionally',
    from: '--from <n>             1-based current rule index; also accepted positionally',
    to: '--to <n>               1-based target rule position; also accepted positionally'
  },
  'magpie account forget': {
    agent:
      '--agent <agent>        Agent whose saved account is removed; also accepted positionally',
    target: '--target <target>      Account email or alias to forget; also accepted positionally'
  },
  'magpie requests': {
    window: '--window <dur>         Time window: 15m, 1h (default), 6h, 24h, or 7d',
    limit: '--limit <n>            Maximum rows to return (1-200, default 50)',
    provider: '--provider <id>        Filter requests by provider ID',
    account: '--account <name>       Filter requests by account name'
  }
}
