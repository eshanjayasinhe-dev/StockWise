import hashlib
import json
from datetime import datetime, timezone
from uuid import uuid4

from app.core.config import get_settings
from app.db.mongo import get_database


def create_audit_event(db, business_id: str, event_type: str, reference_id: str, payload: dict, actor_id: str, session=None) -> str:
    created_at = datetime.now(timezone.utc)
    canonical = json.dumps({
        "business_id": business_id,
        "event_type": event_type,
        "reference_id": reference_id,
        "payload": payload,
        "actor_id": actor_id,
        "created_at": created_at.isoformat(),
    }, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    event_id = str(uuid4())
    event = {
        "_id": event_id,
        "business_id": business_id,
        "event_type": event_type,
        "reference_id": reference_id,
        "payload": payload,
        "actor_id": actor_id,
        "created_at": created_at,
        "canonical_json": canonical,
        "event_hash": "0x" + hashlib.sha256(canonical.encode("utf-8")).hexdigest(),
        "blockchain_status": "pending",
        "transaction_hash": None,
    }
    db.audit_events.insert_one(event, session=session)
    return event_id


def submit_event(event_id: str) -> None:
    db = get_database()
    event = db.audit_events.find_one({"_id": event_id})
    if not event:
        return
    settings = get_settings()
    if not all([settings.ethereum_rpc_url, settings.stockwise_contract_address, settings.ethereum_private_key, settings.ethereum_chain_id]):
        db.audit_events.update_one({"_id": event_id}, {"$set": {"blockchain_status": "pending", "blockchain_note": "Blockchain credentials are not configured."}})
        return
    try:
        from web3 import Web3

        w3 = Web3(Web3.HTTPProvider(settings.ethereum_rpc_url, request_kwargs={"timeout": 15}))
        if not w3.is_connected():
            raise RuntimeError("Blockchain RPC is not reachable.")
        account = w3.eth.account.from_key(settings.ethereum_private_key)
        abi = [
            {"type": "function", "name": "recordHash", "stateMutability": "nonpayable", "inputs": [{"name": "eventHash", "type": "bytes32"}], "outputs": []},
            {"type": "function", "name": "contains", "stateMutability": "view", "inputs": [{"name": "eventHash", "type": "bytes32"}], "outputs": [{"name": "", "type": "bool"}]},
        ]
        contract = w3.eth.contract(address=Web3.to_checksum_address(settings.stockwise_contract_address), abi=abi)
        digest = bytes.fromhex(event["event_hash"][2:])
        if contract.functions.contains(digest).call():
            db.audit_events.update_one({"_id": event_id}, {"$set": {"blockchain_status": "confirmed", "blockchain_note": "Hash was already present on-chain."}})
            return
        transaction = contract.functions.recordHash(digest).build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "chainId": settings.ethereum_chain_id,
            "gas": 140000,
            "gasPrice": w3.eth.gas_price,
        })
        signed = account.sign_transaction(transaction)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=45)
        state = "confirmed" if receipt.status == 1 else "failed"
        db.audit_events.update_one({"_id": event_id}, {"$set": {
            "blockchain_status": state,
            "transaction_hash": tx_hash.hex(),
            "block_number": receipt.blockNumber,
            "blockchain_note": None if state == "confirmed" else "The chain returned a reverted transaction.",
        }})
    except Exception as exc:
        db.audit_events.update_one({"_id": event_id}, {"$set": {"blockchain_status": "failed", "blockchain_note": str(exc)[:240]}})


def verify_event(event_id: str) -> dict:
    db = get_database()
    event = db.audit_events.find_one({"_id": event_id})
    if not event:
        raise LookupError("Activity record not found.")
    calculated = "0x" + hashlib.sha256(event["canonical_json"].encode("utf-8")).hexdigest()
    local_valid = calculated == event["event_hash"]
    chain_valid = None
    settings = get_settings()
    if settings.ethereum_rpc_url and settings.stockwise_contract_address:
        try:
            from web3 import Web3

            w3 = Web3(Web3.HTTPProvider(settings.ethereum_rpc_url, request_kwargs={"timeout": 15}))
            abi = [{"type": "function", "name": "contains", "stateMutability": "view", "inputs": [{"name": "eventHash", "type": "bytes32"}], "outputs": [{"name": "", "type": "bool"}]}]
            contract = w3.eth.contract(address=Web3.to_checksum_address(settings.stockwise_contract_address), abi=abi)
            chain_valid = bool(contract.functions.contains(bytes.fromhex(event["event_hash"][2:])).call())
        except Exception:
            chain_valid = False
    return {"event_id": event_id, "local_hash_valid": local_valid, "blockchain_status": event.get("blockchain_status", "pending"), "blockchain_hash_valid": chain_valid}

