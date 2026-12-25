// forward LISTEN_IP PORT TO_IP: passes UDP on between one client and TO_IP:PORT, with a thread for each direction. For a Mac whose Docker
// loses packets: cc -O2 -o forward forward.c. When it ends (Ctrl-C) it says what it has passed on, and how often a queue was full.
#include <arpa/inet.h>
#include <errno.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/socket.h>
#include <unistd.h>

static int in, out;
static struct sockaddr_in client;
static volatile int known;
static volatile long passed[2], full[2], failed[2];

static int open_at(const char *ip, int port, int join) {
  int s = socket(AF_INET, SOCK_DGRAM, 0);
  struct sockaddr_in a = {.sin_family = AF_INET, .sin_port = htons(port)};
  if (inet_pton(AF_INET, ip, &a.sin_addr) != 1) { fprintf(stderr, "%s is no address\n", ip); exit(1); }
  for (int n = 8 << 20; setsockopt(s, SOL_SOCKET, SO_RCVBUF, &n, sizeof n) && n > 65536;) n /= 2;
  for (int n = 4 << 20; setsockopt(s, SOL_SOCKET, SO_SNDBUF, &n, sizeof n) && n > 65536;) n /= 2;
  if (join ? connect(s, (void *)&a, sizeof a) : bind(s, (void *)&a, sizeof a)) { perror(ip); exit(1); }
  return s;
}

// macOS does not wait when the queue of the card is full.
static void pass(int s, const char *b, ssize_t n, struct sockaddr_in *to, int way) {
  while (sendto(s, b, n, 0, (void *)to, to ? sizeof *to : 0) < 0) {
    if (errno != ENOBUFS && errno != EAGAIN) { failed[way]++; return; }
    full[way]++;
    usleep(50);
  }
  passed[way]++;
}

static void *back(void *unused) {
  char b[2048];
  for (;;) { ssize_t n = recv(out, b, sizeof b, 0); if (n >= 0 && known) pass(in, b, n, &client, 1); }
  return unused;
}

static void report(int unused) {
  char b[200];
  int n = snprintf(b, sizeof b, "in %ld, queue full %ld, failed %ld. back %ld, queue full %ld, failed %ld\n", passed[0], full[0], failed[0], passed[1], full[1], failed[1]);
  (void)unused; (void)!write(2, b, n); _exit(0);
}

int main(int count, char **word) {
  if (count != 4) { fprintf(stderr, "usage: forward LISTEN_IP PORT TO_IP\n"); return 2; }
  int port = atoi(word[2]);
  in = open_at(word[1], port, 0); out = open_at(word[3], port, 1);
  signal(SIGINT, report); signal(SIGTERM, report);
  pthread_t t; pthread_create(&t, 0, back, 0);
  char b[2048];
  struct sockaddr_in from;
  for (;;) {
    socklen_t len = sizeof from;
    ssize_t n = recvfrom(in, b, sizeof b, 0, (void *)&from, &len);
    if (n < 0) continue;
    if (!known || from.sin_port != client.sin_port || from.sin_addr.s_addr != client.sin_addr.s_addr) { client = from; known = 1; }
    pass(out, b, n, 0, 0);
  }
}
