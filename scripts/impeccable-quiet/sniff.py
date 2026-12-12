#!/usr/bin/env python3
"""Log every packet on one interface: the only way out of the session's network namespace.

    sniff.py <interface> <log>

One line per packet sent out of the namespace (time, protocol, destination, TCP flags),
plus the DNS name of each query and the TLS server name (SNI) of each ClientHello.
Packets coming back are counted, not logged. Stops on SIGTERM and writes a summary.
"""
import signal
import socket
import struct
import sys
import time

iface, log_path = sys.argv[1], sys.argv[2]
ETH_P_ALL = 0x0003
sock = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(ETH_P_ALL))
sock.bind((iface, 0))
log = open(log_path, "w", buffering=1)
log.write(f"# {time.strftime('%Y-%m-%dT%H:%M:%S%z')} logging every packet on {iface}\n")
peers = {}  # (proto, dst, port) -> set of names
counts = {"out": 0, "in": 0}
running = True


def stop(*_):
    global running
    running = False


signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)


def dns_qname(payload):
    try:
        pos, labels = 12, []
        while payload[pos]:
            length = payload[pos]
            labels.append(payload[pos + 1 : pos + 1 + length].decode("ascii", "replace"))
            pos += 1 + length
        qtype = struct.unpack("!H", payload[pos + 1 : pos + 3])[0]
        return f"dns-query {'.'.join(labels)} type={qtype}"
    except (IndexError, struct.error):
        return "dns-query (unparsed)"


def tls_sni(payload):
    # TLS record: handshake (22), ClientHello (1).
    if len(payload) < 6 or payload[0] != 22 or payload[5] != 1:
        return None
    try:
        pos = 5 + 4 + 2 + 32  # record header, handshake header, version, random
        pos += 1 + payload[pos]  # session id
        pos += 2 + struct.unpack("!H", payload[pos : pos + 2])[0]  # cipher suites
        pos += 1 + payload[pos]  # compression methods
        end = pos + 2 + struct.unpack("!H", payload[pos : pos + 2])[0]
        pos += 2
        while pos + 4 <= end:
            ext_type, ext_len = struct.unpack("!HH", payload[pos : pos + 4])
            if ext_type == 0:
                name_len = struct.unpack("!H", payload[pos + 7 : pos + 9])[0]
                return "tls-sni " + payload[pos + 9 : pos + 9 + name_len].decode("ascii", "replace")
            pos += 4 + ext_len
        return "tls-clienthello (no sni)"
    except (IndexError, struct.error):
        return "tls-clienthello (unparsed)"


while running:
    try:
        frame, (_, _, pkttype, _, _) = sock.recvfrom(65535)
    except InterruptedError:
        continue
    except OSError:
        break
    # pkttype 4 is PACKET_OUTGOING: sent by this namespace.
    if pkttype != socket.PACKET_OUTGOING:
        counts["in"] += 1
        continue
    counts["out"] += 1
    ethertype = struct.unpack("!H", frame[12:14])[0]
    stamp = time.strftime("%H:%M:%S")
    if ethertype == 0x0800:
        ihl = (frame[14] & 0x0F) * 4
        proto = frame[23]
        dst = socket.inet_ntoa(frame[30:34])
        l4 = 14 + ihl
    elif ethertype == 0x86DD:
        proto = frame[20]
        dst = "[" + socket.inet_ntop(socket.AF_INET6, frame[38:54]) + "]"
        l4 = 54
    else:
        log.write(f"{stamp} ethertype=0x{ethertype:04x} len={len(frame)}\n")
        peers.setdefault((f"ethertype-0x{ethertype:04x}", "-", 0), set())
        continue
    note = ""
    if proto == 6:
        port = struct.unpack("!H", frame[l4 + 2 : l4 + 4])[0]
        offset = (frame[l4 + 12] >> 4) * 4
        flags = frame[l4 + 13]
        flag_text = "".join(c for c, bit in zip("FSRPAU", range(6)) if flags & (1 << bit))
        payload = frame[l4 + offset :]
        name = tls_sni(payload) if payload else None
        note = f" flags={flag_text} payload={len(payload)}" + (f" {name}" if name else "")
        kind = "tcp"
    elif proto == 17:
        port = struct.unpack("!H", frame[l4 + 2 : l4 + 4])[0]
        payload = frame[l4 + 8 :]
        name = dns_qname(payload) if port == 53 else None
        note = f" payload={len(payload)}" + (f" {name}" if name else "")
        kind = "udp"
    else:
        port, name, kind = 0, None, f"ipproto-{proto}"
    log.write(f"{stamp} {kind} -> {dst}:{port}{note}\n")
    names = peers.setdefault((kind, dst, port), set())
    if name:
        names.add(name)

log.write(f"# summary: {counts['out']} packets out, {counts['in']} in\n")
for (kind, dst, port), names in sorted(peers.items()):
    log.write(f"# peer {kind} {dst}:{port} {' | '.join(sorted(names)) or '-'}\n")
log.close()
