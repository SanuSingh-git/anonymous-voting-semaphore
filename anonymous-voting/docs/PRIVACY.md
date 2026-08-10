# Privacy Architecture

This project demonstrates privacy-preserving voting on Ethereum using **Semaphore v4** and zero-knowledge proofs.

The goal is to let eligible participants vote **without revealing which eligible member cast a particular vote**, while still keeping the election logic verifiable on-chain.

---

## 1. Why privacy is needed

A normal blockchain voting system usually links a wallet address directly to a vote.

That creates a visible mapping like:

```text
wallet address → vote
```

Anyone inspecting the chain can see who submitted the transaction.

This project avoids that by using Semaphore to prove:

> “I am a valid member of this group”

without revealing:

> “which member I am”

---

## 2. What this project protects

This system protects the privacy of the **voting action**.

It allows:

* eligibility verification
* anonymous vote casting
* on-chain proof validation
* duplicate vote prevention within a poll scope

It does **not** hide everything. The following remain public:

* blockchain transactions
* poll creation and poll results
* contract state
* membership management events
* the fact that a vote was cast

Also, membership approval is administrator-controlled, so this is **not a fully anonymous onboarding system**.

The primary privacy property is:

> An eligible member can cast a vote without revealing which member they are.

---

## 3. Semaphore in this project

The project uses Semaphore to manage voting eligibility through zero-knowledge membership proofs.

### Core Semaphore concepts used

#### Identity

Each participant creates a Semaphore identity locally in the browser.

The private identity is never sent to the blockchain.

#### Identity commitment

The private identity is converted into a public commitment.

That commitment is what gets added to the Semaphore group.

#### Semaphore group

The voting contract creates its own Semaphore group on deployment.

Eligible identity commitments are added to this group.

#### Merkle tree

Semaphore represents group membership using a Merkle tree.

The frontend reconstructs the tree locally from the contract’s stored members before generating a proof.

#### Zero-knowledge proof

When voting, the frontend generates a Semaphore proof locally in the browser.

The proof shows that the user is a valid group member, but it does not reveal the identity behind the proof.

#### Nullifier

Semaphore includes a nullifier so the same identity cannot be used to vote repeatedly in the same scope.

In this project, the **poll ID is used as the proof scope**, so each poll has its own voting scope.

---

## 4. Membership model

This project uses an **admin-controlled membership flow**.

### Step 1: Request to join

A participant submits an identity commitment through the contract.

The contract stores:

* the requester wallet address
* the requested identity commitment
* the request timestamp

### Step 2: Approval or rejection

The contract owner can approve or reject the request.

If approved, the commitment is added to the Semaphore group.

### Privacy note

The membership request itself is not anonymous to the administrator, because it records the requester address.

That is intentional in this prototype.

The privacy guarantee applies to the **vote**, not to the membership request.

---

## 5. Voting flow

The voting flow works like this:

```text
Wallet
  ↓
Semaphore identity created or loaded locally
  ↓
Identity commitment
  ↓
Admin-approved Semaphore group membership
  ↓
Local Merkle tree reconstruction
  ↓
ZK proof generation in browser
  ↓
Proof submitted to smart contract
  ↓
Semaphore proof verification on-chain
  ↓
Anonymous vote counted
```

### Proof generation

The frontend uses Semaphore libraries to generate the proof locally.

The proof includes:

* Merkle tree depth
* Merkle tree root
* nullifier
* vote message
* poll scope
* proof points

### On-chain verification

The smart contract checks:

* the poll exists
* the poll is active
* the selected option is valid
* the proof is valid for the contract’s Semaphore group

Only after verification does the contract count the vote.

---

## 6. Poll scope and replay prevention

Each poll is mapped to a Semaphore scope.

In this project, the poll ID is used as the proof scope.

That means:

* the same eligible member can vote in different polls
* the same member cannot reuse the same proof context to vote repeatedly in the same poll

This scope separation is important because it ties proof validity to a single poll.

---

## 7. What is verified on-chain

The smart contract verifies the Semaphore proof before counting the vote.

That gives the system:

* public verifiability
* group-based eligibility enforcement
* on-chain vote accounting
* privacy for the voter’s identity during the vote

The contract does **not** need to know which member voted.

It only needs to know that:

> a valid member of the correct Semaphore group produced a valid proof for the current poll scope

---

## 8. What is stored locally

The browser frontend creates or loads the Semaphore identity locally.

The identity is stored in `localStorage` keyed to the connected wallet.

That means:

* the private identity is not uploaded to the blockchain
* the proof is generated client-side
* the user keeps control of the local identity material

If browser storage is cleared, the local identity may be lost unless it was backed up separately.

---

## 9. Trust model

This project assumes an administrator controls membership approval and poll creation.

So the trust model is:

* **admin controls who enters the voting group**
* **Semaphore protects who cast the vote**
* **the blockchain verifies the vote without learning the voter identity**

This is a practical hackathon privacy model, not a fully decentralized election authority.

---

## 10. Technology summary

### Blockchain

* Ethereum
* Sepolia testnet
* Solidity `^0.8.23`

### Privacy layer

* Semaphore v4.14.3
* Identity commitments
* Merkle tree membership
* Zero-knowledge proofs
* Nullifiers
* Scope-based voting

### Frontend

* JavaScript
* Ethers.js
* MetaMask
* Client-side proof generation

---

## 11. Why Semaphore is a fit here

Semaphore is useful here because it separates:

* **authorization**
* **identity disclosure**

That makes it a good match for anonymous voting, where the system must verify that someone is eligible without exposing who that person is.

This project applies that primitive to a real on-chain workflow:

* membership management
* poll creation
* anonymous vote casting
* on-chain verification
* public result aggregation

---

## 12. Summary

This project uses Semaphore to build a voting system where:

* eligible users can prove membership privately
* votes are validated on-chain
* the voter’s identity is not revealed during voting
* duplicate voting is prevented within a poll scope

The result is a privacy-preserving Ethereum voting dApp with verifiable on-chain outcomes.
