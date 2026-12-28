# Sections

One folder for each part of the software. A section's screens, dialogs and data hooks live only in its folder.

| Section                                                         | Phase              | Status         |
| --------------------------------------------------------------- | ------------------ | -------------- |
| [School administration](./school-administration)                | 01, 02, 03, 05, 06 | In progress    |
| [Principal and leadership](./leadership)                        | 13                 | Not started    |
| [Teacher](./teacher)                                            | 04                 | In development |
| [Examination controller](./examinations)                        | 06                 | In development |
| [Public admission](./public-admission)                          | 02                 | Built          |
| [Student](./student)                                            | 07                 | Own record     |
| [Guardian](./guardian)                                          | 07                 | Own record     |
| [Finance and accounting](./finance)                             | 08                 | Not started    |
| [Inventory, procurement and POS](./inventory)                   | 09                 | Not started    |
| [HR and staff](./hr)                                            | 10                 | Not started    |
| [Campus services](./campus-services)                            | 11                 | Not started    |
| [Zerosoft26 platform administration](./platform-administration) | 14                 | Not started    |

Code that more than one section uses goes in [`../shared`](../shared). A section must not import from another section.
