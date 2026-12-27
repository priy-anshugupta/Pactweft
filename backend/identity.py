"""One local trust boundary. Only public receipts leave the process."""

import time, secrets, hashlib
import rfc8785
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)


def digest(value):
    return hashlib.sha256(rfc8785.dumps(value)).hexdigest()


class Agent:
    def __init__(self, name):
        self.name = name
        self._key = Ed25519PrivateKey.generate()
        self.public = self._key.public_key().public_bytes_raw().hex()

    def sign(self, body):
        return self._key.sign(rfc8785.dumps(body)).hex()

    def send(self, grant, action, payload, issuer=None):
        body = {
            **grant,
            "issuer": issuer or self.name,
            "action": action,
            "message": secrets.token_hex(12),
            "hash": digest(payload),
        }
        return dict(body=body, signature=self.sign(body), payload=payload)


def check_signature(public, body, signature):
    Ed25519PublicKey.from_public_bytes(bytes.fromhex(public)).verify(
        bytes.fromhex(signature), rfc8785.dumps(body)
    )


class Gateway:
    def __init__(self, run, agents):
        self.run = run
        self.keys = {k: a.public for k, a in agents.items()}
        self.used = {}
        self.active = {}
        self.epoch = 0

    def grant(self, actor, slot, attempt=1):
        name = actor.name
        grant = dict(
            version=1,
            run=self.run["id"],
            epoch=self.epoch,
            slot=slot,
            attempt=attempt,
            task=digest(self.run["goal"]),
            catalog=digest(self.run["catalog"]),
            audience="controller",
            expires=int(time.time()) + 20,
            challenge=secrets.token_hex(16),
            key=digest(self.keys[name])[:16],
        )
        proof = actor.sign(grant)
        check_signature(self.keys[name], grant, proof)
        self.active[name] = grant
        return grant

    def revoke(self):
        self.epoch += 1
        self.active.clear()

    def receive(self, sender, packet):
        body = packet["body"]
        # sender comes from the authenticated channel, never the claimed name.
        check_signature(self.keys[sender], body, packet["signature"])
        if body["issuer"] != sender:
            raise PermissionError("Issuer mismatch")
        grant = self.active.get(sender)
        if not grant or int(time.time()) >= grant["expires"]:
            raise PermissionError("Expired or revoked")
        allowed = {
            "lead": {"plan"},
            "transport": {"accept", "propose"},
            "venue": {"accept", "propose"},
            "uniqueness": {"accept", "propose"},
            "completeness": {"accept", "propose"},
            "review": {"review"},
            "capacity": {"accept", "propose"},
            "latency": {"accept", "propose"},
        }
        if body["action"] not in allowed[grant["slot"]]:
            raise PermissionError("Scope denied")
        expected = {
            **grant,
            "issuer": sender,
            "action": body["action"],
            "message": body["message"],
            "hash": digest(packet["payload"]),
        }
        if body != expected:
            raise PermissionError("Envelope mismatch")
        key = (sender, body["message"])
        if key in self.used:
            if self.used[key] != packet:
                raise PermissionError("Conflicting message")
            return False
        self.used[key] = packet
        return True
