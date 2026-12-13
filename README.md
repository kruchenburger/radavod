# Radavod

[Русская версия](README.ru.md)

A private family tree site that a family runs on its own Cloudflare account. Radavod is the Belarusian word for a family tree.

Radavod runs on Cloudflare Workers with separate SQLite Durable Objects for the tree and for access. Relatives join by invitation, explore the tree in several views and open earlier versions. The interface is available in English and Russian.

[Set up a trial installation](docs/self-deploy.md) and visit `/sample` there to explore 300 invented people. Try importing the [fictional family table](test/exchange/family-table.csv). Test recovery before entrusting it with family records. Work towards the [first release](docs/roadmap.md) is ongoing.

This repository holds code and invented examples only. A family's data stays in that family's own installation.

## License

[MIT](LICENSE)
