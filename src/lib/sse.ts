type Client = { id: string; controller: ReadableStreamDefaultController };

const clients = new Set<Client>();

export function addClient(client: Client) {
  clients.add(client);
}

export function removeClient(client: Client) {
  clients.delete(client);
}

export function broadcast(data: string) {
  clients.forEach((client) => {
    try {
      client.controller.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));
    } catch {
      clients.delete(client);
    }
  });
}