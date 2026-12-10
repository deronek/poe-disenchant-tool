# poe-disenchant-tool

[![Vercel Deploy](data/readme/vercel-deployed.svg)](https://poe-disenchant-tool.vercel.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

Path of Exile tool for calculating unique item disenchanting efficiency across multiple leagues. It compares market prices against Thaumaturgic Dust values to find which uniques are worth buying and disenchanting.

## Usage

1. Sort by Dust / Chaos to find the most efficient trades.
   - If you buy through async trades and pay the Gold Fee each time, use the Efficiency column in Dust / Total Cost mode instead so the fee is included.
2. Apply filters to skip items with low Dust Value or a high Gold Fee.
3. Open an item's Trade Search and buy any listing at a good price.
4. Mark purchased items to track progress across sessions.
5. Stop once your sort metric drops below your target. A common cut-off for Dust / Chaos is 5,000.
6. Prices refresh hourly. When fresh listings appear, clear your marks and repeat.

## Features

- Market prices from the poe.ninja API, refreshed hourly
- Multi-league support
- Dust Value based on item level, quality and influences
- Gold Fee estimates for async trades
- Catalyst recommendations for jewellery based on catalyst market prices
- Configurable Efficiency metric (see [Efficiency](#efficiency))
- Trade search links that honor adjustable settings (see [Trade settings](#trade-settings))
- Marks, filters, and user settings persist between sessions

### Dust Value

Dust values come from community-sourced mappings based on ilvl 84 data. Items with a lower normal maximum item level use that level instead, with the corresponding dust multiplier.

- Weapons and armour use q20 values.
  - Items that cannot have quality use q0 values instead.
- Jewellery uses whichever of two values yields more Dust / Chaos:
  - With catalysts (q20), after buying 20 of the cheapest catalyst on the market.
  - Without catalysts (q0), using the item as-is.
- Items with a Catalyst Recommendation are highlighted in the table.

### Key metrics

- **Dust / Chaos.** `dustValue / acquisitionChaosCost`, where acquisition cost is the item price plus any applicable Catalyst Cost. Higher is more efficient.
- **Gold Fee.** The estimated gold cost charged by the trade site for async trades.
- **Dust / Gold.** `dustValue / goldFee`. Higher means more dust per gold spent.
- **Dust / Total Cost.** Dust divided by the item's Total Cost: its price, any Catalyst Cost, and the Gold Fee converted to Chaos at your Gold valuation (see [Efficiency](#efficiency)).

### Efficiency

The Efficiency column ranks items using one of three selectable modes:

- **Dust / Total Cost.** The default mode. Adds the Gold Fee converted to Chaos at your Gold valuation to the item price and any Catalyst Cost.
- **Dust / Chaos / Slot.** Divides Dust / Chaos by the item's inventory slot count, so small items compete with large ones.
- **Dust / Gold.** Ignores price and compares Dust Value against the Gold Fee.

In Total Cost mode each row shows a breakdown of the Total Cost, including the Catalyst Cost for jewellery with a Catalyst Recommendation.

### Trade settings

Trade search links honor these settings:

- Minimum Item Level, from 65 to 84. Defaults to 84. Lower-level listings yield less dust than shown. Items with a lower normal maximum use that cap for dust calculations and for trade searches when your minimum is higher
- Include Corrupted Items, enabled by default
- Online Status, matching the options available on the trade site
- Listing Time, from Up to an hour ago to Up to a week ago

## Development

See the [development guide](docs/development.md) for the tech stack, local setup, testing, and project data commands.

## Credits

- @rasmuskl for [poe.ninja](https://poe.ninja) and its API providing the price data
- @alserom for creating [this list](https://gist.github.com/alserom/22bdd4106806cbd4f85a5cb8c4345c08#file-poe-dust-csv), used as the basis for dust value calculations
- [PoEDB.tw](https://poedb.tw) for unique item and dust value data

## License

MIT
