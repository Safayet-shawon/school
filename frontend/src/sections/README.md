# Sections

One folder for each part of the software. A section's screens, dialogs and data hooks live only in its folder.

| Section                                                         | Phase          | Status      |
| --------------------------------------------------------------- | -------------- | ----------- |
| [School administration](./school-administration)                | 01, 02, 03, 05 | In progress |
| [Principal and leadership](./leadership)                        | 13             | Not started |
| [Teacher](./teacher)                                            | 04             | Not started |
| [Examination controller](./examinations)                        | 06             | Not started |
| [Student](./student)                                            | 07             | Not started |
| [Guardian](./guardian)                                          | 07             | Not started |
| [Finance and accounting](./finance)                             | 08             | Not started |
| [Inventory, procurement and POS](./inventory)                   | 09             | Not started |
| [HR and staff](./hr)                                            | 10             | Not started |
| [Campus services](./campus-services)                            | 11             | Not started |
| [Zerosoft26 platform administration](./platform-administration) | 14             | Not started |

Code that more than one section uses goes in [`../shared`](../shared). A section must not import from another section.
