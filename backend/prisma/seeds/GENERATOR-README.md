# ThreatDefend Data Generator

A configurable test data generator for the ThreatDefend application. Generates realistic cases, missions, artefacts, and related data for development and testing.

## Quick Start

From the backend directory:

```bash
# Generate default dataset (10 cases, 20 missions, 100 artefacts)
npm run generate-data

# Generate small dataset (5 cases, 10 missions, 50 artefacts)
npm run generate-data:small

# Generate medium dataset (25 cases, 50 missions, 250 artefacts)
npm run generate-data:medium

# Generate large dataset (50 cases, 100 missions, 500 artefacts)
npm run generate-data:large

# Generate extra large dataset (100 cases, 200 missions, 1000 artefacts)
npm run generate-data:xlarge
```

## Custom Configuration

Generate a custom amount of data:

```bash
npm run generate-data -- --cases 20 --missions 40 --artefacts 200
```

### Available Options

- `--cases <number>` - Number of cases to generate
- `--missions <number>` - Number of missions to generate
- `--artefacts <number>` - Number of artefacts to generate
- `--preset <name>` - Use a preset configuration (small, default, medium, large, xlarge)

## What Gets Generated

### Cases
- **Realistic scam scenarios** targeting major banks (HSBC, Standard Chartered, Bank of China, etc.)
- **Multiple source types**: URLs, SMS messages, customer service handles, screenshots
- **Varied detection dates** spanning the last 30 days
- **Different statuses**: OPEN, IN_PROGRESS, AWAITING_REVIEW, COMPLETED

### Missions
- **Linked to cases** with appropriate personas and allowlist targets
- **Various states**: IDLE, ASSIGNED, ENGAGING, EXTRACTING, AWAITING_ADJUDICATION, VERIFIED, COMPLETED
- **Realistic transcripts** for missions that have started
- **Extraction goals**: MULE_ACCOUNT, WALLET, URL, HANDLE, ALL
- **Timestamps** showing progression through mission lifecycle

### Artefacts
- **Multiple types**: Bank accounts, crypto wallets, URLs, phone numbers, emails, handles
- **Realistic formats**:
  - Bank accounts: `123-456789-123` (HSBC format)
  - Crypto wallets: `0x...` (Ethereum), `bc1q...` (Bitcoin SegWit)
  - Phone numbers: `+852...`, `+86...`, etc.
  - Scam URLs: `https://hsbc-secure-verify.scam-1234.com`
- **Source spans** showing where the artefact was extracted from
- **Verification states**: EXTRACTED (most common), REVIEWED, VERIFIED, REJECTED
- **Confidence scores** between 0.6 and 0.99

## Presets

| Preset | Cases | Missions | Artefacts | Use Case |
|--------|-------|----------|-----------|----------|
| **small** | 5 | 10 | 50 | Quick testing, demos |
| **default** | 10 | 20 | 100 | Development |
| **medium** | 25 | 50 | 250 | Integration testing |
| **large** | 50 | 100 | 500 | Performance testing |
| **xlarge** | 100 | 200 | 1000 | Load testing |

## Base Data

The generator automatically ensures the following base data exists:

- **Users**: Default analyst user (`analyst1` / `demo123`)
- **Personas**: 6 personas (cautious-senior, tech-savvy-student, busy-professional, etc.)
- **Allowlist Targets**: 10 synthetic targets for mission engagement

## Examples

### Generate a large dataset for performance testing
```bash
cd backend
npm run generate-data:large
```

### Generate custom data for specific scenario testing
```bash
cd backend
npm run generate-data -- --cases 100 --missions 50 --artefacts 500
```

### Reset and regenerate
```bash
cd backend
# Clear all data and regenerate with medium preset
npm run db:reset
npm run generate-data:medium
```

## Data Characteristics

### Realistic Bank Names
- HSBC
- Standard Chartered
- Bank of China
- Hang Seng Bank
- DBS Bank
- Citibank
- OCBC Bank
- Bank of East Asia

### Scam Patterns
- Phishing URLs with realistic domains
- SMS-based scams with urgency tactics
- Fake customer service handles
- Cryptocurrency wallet addresses
- Bank account numbers in proper formats
- Phone numbers with regional prefixes

### Time Distribution
- Cases are distributed across the last 30 days
- Missions start 1-24 hours after case creation
- Missions complete 1-6 hours after starting
- Artefacts are extracted during mission engagement

## Viewing Generated Data

### Via API
```bash
# View dashboard metrics
curl http://localhost:3000/dashboard

# View cases
curl http://localhost:3000/cases

# View pending artefacts for adjudication
curl http://localhost:3000/artefacts?state=EXTRACTED
```

### Via Frontend
Open http://localhost:5173 and navigate to:
- **Dashboard** - Overview of generated data
- **Cases** - Browse generated cases
- **Adjudication** - Review generated artefacts

### Via Prisma Studio
```bash
npm run db:studio
```

## Troubleshooting

### "No base data found"
The generator will automatically create users, personas, and allowlist targets if they don't exist.

### "Database connection error"
Ensure PostgreSQL is running:
```bash
docker-compose up -d
```

### "Too many items to generate"
Large datasets (xlarge preset or custom) may take several seconds. This is normal.

### "Duplicate key errors"
The generator creates unique case numbers and mission numbers. If you run it multiple times without clearing, you may see duplicates. Use `npm run db:reset` to start fresh.

## Technical Details

### Dependencies
- Prisma Client for database access
- date-fns for date manipulation
- Node.js crypto for hash generation

### Data Relationships
```
Case (1) ──→ (N) Mission ──→ (N) Artefact
         └──→ (N) Artefact
         
User (1) ──→ (N) Case
         └──→ (N) Mission

Persona (1) ──→ (N) Mission
AllowlistTarget (1) ──→ (N) Mission
```

### Performance
- **Small**: < 1 second
- **Default**: ~1-2 seconds
- **Medium**: ~3-5 seconds
- **Large**: ~5-10 seconds
- **XLarge**: ~10-20 seconds

## Best Practices

1. **Start small**: Use the default or small preset for initial development
2. **Reset between major changes**: Use `npm run db:reset` when switching between significantly different dataset sizes
3. **Use medium for demos**: The medium preset provides enough data to showcase features without overwhelming
4. **Use large/xlarge for testing**: Performance and load testing should use larger datasets
5. **Customize for specific scenarios**: Use custom options when testing specific features (e.g., many artefacts per case)

## Contributing

To add new data patterns:

1. Edit `generator.ts`
2. Add new templates to the data template section
3. Update the generator functions as needed
4. Test with `npm run generate-data:small`

## License

Internal Capco demo tool - not for production use.
