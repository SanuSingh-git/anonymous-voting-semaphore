# Anonymous Voting dApp

A privacy-preserving voting application built on Ethereum using **Semaphore zero-knowledge proofs**. The system allows eligible members to cast votes without revealing which member cast a particular vote, while keeping membership management and poll results verifiable on-chain.

> **Built for the IITG.eth Hackathon — Building Private Applications Using Ethereum**

---

## Overview

Traditional blockchain voting provides transparency, but it can also expose the relationship between a wallet address and its vote.

This project uses **Semaphore** to separate **eligibility** from **voting identity**.

An eligible participant registers a Semaphore identity commitment in the voting group. When voting, the participant generates a zero-knowledge proof demonstrating membership in the group without revealing which identity generated the proof.

The smart contract verifies the proof on-chain before recording the vote.

### Core privacy property

The blockchain can verify:

> "An eligible member of this voting group cast this vote."

without learning:

> "This specific member cast this vote."

---

## Problem

Blockchain-based voting has a fundamental tension between:

* **Verifiability** — votes should be publicly auditable.
* **Privacy** — individual voters should not be identifiable from their votes.
* **Eligibility** — only authorized participants should be able to vote.
* **Double-vote prevention** — a participant should not be able to vote repeatedly in the same poll.

A conventional wallet-based voting system often links:

```text
Wallet Address → Vote
```

because the transaction sender is publicly visible.

This project instead uses Semaphore's zero-knowledge membership proofs:

```text
Eligible Identity
       ↓
Semaphore Identity Commitment
       ↓
Semaphore Group Membership
       ↓
Zero-Knowledge Proof
       ↓
On-chain Verification
       ↓
Anonymous Vote
```

---

# Solution

The application consists of an Ethereum smart contract and a browser-based frontend.

The smart contract:

* Creates and manages a Semaphore group.
* Stores identity commitments for eligible members.
* Supports membership requests and admin approval/rejection.
* Creates and manages polls.
* Verifies Semaphore proofs before accepting votes.
* Stores vote counts on-chain.
* Prevents repeated use of a Semaphore nullifier within the relevant poll scope.

The frontend:

* Connects to MetaMask.
* Creates or restores a wallet-specific Semaphore identity.
* Allows users to request membership.
* Allows the administrator to approve or reject membership requests.
* Generates Semaphore zero-knowledge proofs locally.
* Submits verified anonymous votes to Ethereum.
* Displays poll status and results.

---

# How It Works

## 1. Connect Wallet

The user connects MetaMask to the application.

The application is configured for:

**Ethereum Sepolia Testnet**

```text
Chain ID: 11155111
```

The frontend checks that the connected wallet is using Sepolia before allowing blockchain actions.

---

## 2. Create or Load a Semaphore Identity

The frontend creates a Semaphore identity using:

```javascript
new Identity()
```

The identity is stored locally in the browser using `localStorage`, keyed to the connected wallet.

Only the identity commitment is used for on-chain membership.

The private identity itself is not submitted to the blockchain.

Conceptually:

```text
Private Semaphore Identity
        │
        └──→ Identity Commitment
                    │
                    ↓
             Ethereum / Semaphore
```

The identity can subsequently be restored from its locally stored exported representation.

---

## 3. Membership

The voting contract maintains a Semaphore group.

A participant can submit an identity commitment through:

```text
requestToJoin(identityCommitment)
```

The contract records the request together with the requesting wallet address.

The administrator can then:

```text
Approve Request
        ↓
semaphore.addMember(...)
        ↓
Identity Commitment becomes a Semaphore group member
```

or reject the request.

The administrator can also directly add one or multiple identity commitments.

### Important distinction

The membership process is **admin-controlled eligibility management**.

The administrator may know which wallet submitted a membership request and which identity commitment was associated with that request.

However, the subsequent voting transaction does **not** use the voter's wallet as the identity being revealed by the Semaphore proof.

The privacy guarantee applies to the **voting action**, rather than providing anonymous admission to the voting group.

---

# Semaphore Privacy Architecture

This project uses several core concepts from the Semaphore protocol.

## Identity

Each participant creates a Semaphore identity consisting of private information from which an identity commitment is derived.

The private identity remains on the user's device.

The application uses the identity locally to generate zero-knowledge proofs.

---

## Identity Commitment

The identity commitment is the public representation of the Semaphore identity used for group membership.

The smart contract stores commitments rather than requiring the participant's private identity.

The commitment is added to the Semaphore Merkle tree when membership is approved.

---

## Semaphore Group

The voting contract creates a Semaphore group during construction:

```solidity
groupId = semaphore.createGroup(address(this));
```

Eligible identity commitments are subsequently added to this group.

The group therefore represents the set of identities that are authorized to vote.

---

## Merkle Tree

Semaphore maintains group membership using a Merkle tree.

The frontend retrieves the contract's current members and reconstructs a local `Group`:

```javascript
const members = await contract.getMembers();

const group = new Group(
    normalizeCommitments(members)
);
```

The Merkle tree provides the membership structure required to generate a zero-knowledge proof.

---

## Zero-Knowledge Membership Proof

When a participant votes, the frontend generates a Semaphore proof:

```javascript
const proof = await generateProof(
    identity,
    group,
    voteMessage,
    scope,
    treeDepth
);
```

The proof demonstrates that the participant:

1. Possesses a valid Semaphore identity.
2. Is a member of the authorized voting group.
3. Is voting within the specified poll scope.
4. Produces a valid nullifier for that scope.

Crucially, the proof does **not require revealing the underlying identity**.

---

## Nullifier

The Semaphore proof contains a nullifier.

The nullifier allows the protocol to prevent the same identity from successfully using the same voting scope repeatedly without revealing the underlying identity.

In this application:

```javascript
const scope = BigInt(pollId.toString());
```

Therefore, each poll acts as a separate Semaphore voting scope.

This means the same eligible identity can participate in different polls while repeated voting within the same poll can be prevented by Semaphore's nullifier mechanism.

---

## On-Chain Proof Verification

The frontend submits the generated proof to:

```solidity
function vote(
    ISemaphore.SemaphoreProof calldata proof
) external
```

The poll ID is derived from the proof scope:

```solidity
uint256 pollId = proof.scope;
```

The contract checks that:

* The poll exists.
* The poll is not closed.
* The poll has started.
* The poll has not ended.
* The selected option is valid.

It then asks Semaphore to validate the proof:

```solidity
semaphore.validateProof(
    groupId,
    proof
);
```

Only after successful proof validation is the vote counted.

---

# Anonymous Voting Flow

The complete voting flow is:

```text
┌──────────────────────┐
│     User Wallet      │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Semaphore Identity   │
│   stored locally     │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Identity Commitment  │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Semaphore Group      │
│ Membership            │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Select Poll + Option │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Generate ZK Proof    │
│ locally in browser   │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Semaphore Proof      │
│ + Nullifier          │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Ethereum Smart       │
│ Contract             │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Semaphore Proof      │
│ Verification         │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Vote Count Updated   │
│ On-Chain             │
└──────────────────────┘
```

---

# Smart Contract

The main contract is:

```text
AnonymousVoting
```

It integrates with the Semaphore protocol through:

```solidity
ISemaphore
```

### Main contract responsibilities

### Membership

```solidity
requestToJoin()
approveMembershipRequest()
rejectMembershipRequest()
addMember()
addMembers()
getMembers()
```

### Poll management

```solidity
createPoll()
closePoll()
getPoll()
getPollOptions()
getPollIds()
isPollActive()
```

### Voting

```solidity
vote()
```

### Results

```solidity
getResults()
getOptionVotes()
getPollCount()
```

---

# Poll Architecture

Each poll contains:

* Question
* Options
* Start time
* End time
* Closed status
* Total vote count

Each poll receives a unique ID.

The poll ID is used as the Semaphore proof scope:

```text
Poll ID → Semaphore Scope
```

This isolates voting authorization/nullifier usage between different polls.

---

# Ethereum Deployment

### Network

```text
Ethereum Sepolia Testnet
```

### Chain ID

```text
11155111
```

### AnonymousVoting Contract

```text
0x9295FCF568D6efb246c9F11F95812911fEe89Db6
```

The contract is configured to use the Semaphore deployment address supplied during construction.

The frontend obtains the Semaphore address and group ID directly from the deployed voting contract.

---

# Tech Stack

### Blockchain

* Ethereum
* Ethereum Sepolia Testnet
* Solidity `^0.8.23`

### Privacy

* Semaphore Protocol
* Zero-knowledge proofs
* Semaphore identities
* Identity commitments
* Merkle trees
* Nullifiers

### Frontend

* JavaScript
* Ethers.js
* MetaMask

### Semaphore JavaScript Libraries

```javascript
@semaphore-protocol/core
@semaphore-protocol/group
@semaphore-protocol/proof
```

---

# Setup & Installation

## Prerequisites

Make sure you have:

* Node.js and npm installed
* MetaMask installed in your browser
* Sepolia test ETH for transaction fees
* A modern browser with JavaScript enabled

The application is deployed for the **Ethereum Sepolia Testnet**.

### Network

```text
Network: Ethereum Sepolia
Chain ID: 11155111
```

---

## Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd anonymous-voting-frontend
```

Replace `<YOUR_GITHUB_REPOSITORY_URL>` with the URL of this repository.

---

## Install Dependencies

Install the project's dependencies:

```bash
npm install
```

The application uses:

```text
@semaphore-protocol/core      4.14.3
@semaphore-protocol/data      4.14.3
@semaphore-protocol/group     4.14.3
@semaphore-protocol/identity  4.14.3
@semaphore-protocol/proof     4.14.3
ethers                         6.17.0
vite                           8.2.1
```

The exact dependency versions are specified in `package.json`.

---

## Run the Application

Start the Vite development server:

```bash
npm run dev
```

Vite will display the local development URL in the terminal, typically:

```text
http://localhost:5173/
```

Open the displayed URL in a browser with MetaMask installed.

---

## Production Build

To create a production build:

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

---

## Smart Contract Configuration

The frontend is configured to interact with the deployed `AnonymousVoting` contract on Sepolia.

Current contract address:

```text
0x9295FCF568D6efb246c9F11F95812911fEe89Db6
```

The address is defined in `app.js`:

```javascript
const CONTRACT_ADDRESS =
    "0x9295FCF568D6efb246c9F11F95812911fEe89Db6";
```

No `.env` file is required by the current frontend implementation.

The frontend obtains the configured Semaphore contract address and group ID from the deployed `AnonymousVoting` contract.

---

## Running the Application

### 1. Start the frontend

```bash
npm run dev
```

### 2. Open the application

Open the URL provided by Vite.

### 3. Connect MetaMask

Click **Connect Wallet** and approve the connection request.

### 4. Switch to Sepolia

Make sure MetaMask is connected to:

```text
Ethereum Sepolia
Chain ID: 11155111
```

The application prevents blockchain actions when the wallet is connected to another network.

### 5. Create or Load a Semaphore Identity

Use the identity controls in the application.

A new Semaphore identity is generated locally if one does not already exist for the connected wallet.

The exported identity is stored locally in the browser and is not submitted to the blockchain.

### 6. Join the Voting Group

A participant can submit their identity commitment through **Request to Join**.

The administrator can then approve the request.

After approval, the identity commitment becomes a member of the Semaphore group.

### 7. Vote

Once membership has been approved:

1. Select an active poll.
2. Select an option.
3. Generate the Semaphore zero-knowledge proof.
4. Submit the proof through the `vote()` contract function.
5. Wait for the transaction to be confirmed.
6. View the updated on-chain results.

---

## Administrator Setup

The wallet that deployed the `AnonymousVoting` contract is the initial contract owner.

The owner can:

* Approve membership requests.
* Reject membership requests.
* Add individual members.
* Add multiple members.
* Create polls.
* Close polls.

Administrative functions are protected by the contract's `onlyOwner` modifier.

For a fresh deployment, the contract constructor requires the address of the Semaphore contract:

```solidity
constructor(address _semaphore)
```

During construction, the voting contract creates its own Semaphore group:

```solidity
groupId = semaphore.createGroup(address(this));
```

The resulting group ID can be retrieved through:

```solidity
function groupId() external view returns (uint256)
```

---

## Repository Structure

A typical project structure is:

```text
anonymous-voting-frontend/
│
├── index.html
├── app.js
├── styles.css
├── package.json
└── ...
```

The main application logic is contained in `app.js`.

The Solidity smart contract can be found in the repository's contract/source directory.


# Using the Application

## Participant

1. Connect MetaMask.
2. Switch to Ethereum Sepolia.
3. Create or load your Semaphore identity.
4. Submit a membership request.
5. Wait for the administrator to approve the request.
6. Select an active poll.
7. Select an option.
8. Generate the zero-knowledge proof.
9. Submit the anonymous vote.
10. View the updated results.

---

## Administrator

The wallet that owns the `AnonymousVoting` contract has administrator privileges.

The administrator can:

* Add individual members.
* Add multiple members.
* View pending membership requests.
* Approve membership requests.
* Reject membership requests.
* Create polls.
* Close polls.

Administrative functions are protected by the contract's:

```solidity
onlyOwner
```

modifier.

---

# Privacy & Security Considerations

This project is designed to demonstrate privacy-preserving voting using Semaphore.

### What is protected?

The voting mechanism does not require the participant to reveal their Semaphore identity when submitting a vote.

The blockchain verifies the validity of the participant's group membership through a zero-knowledge proof.

Therefore, the vote transaction itself does not need to contain the voter's identity commitment as the authorization mechanism.

### What remains public?

Because this is an Ethereum application, blockchain transactions and contract state remain publicly observable.

Additionally, membership management is administrator-controlled. A membership request records the requester's wallet address together with the submitted identity commitment.

Therefore, this project should not be interpreted as providing complete anonymity throughout the entire membership lifecycle.

Its primary privacy property is:

> **Eligible members can prove their right to vote without revealing which eligible member they are when casting a vote.**

---

# Why Semaphore?

A conventional wallet-based voting system could implement:

```text
msg.sender → vote
```

which makes the relationship between a wallet and its vote directly observable.

Semaphore provides a different authorization model:

```text
"I am a member of the authorized group"
```

can be proven without revealing:

```text
"which member I am"
```

This makes Semaphore particularly suitable for:

* Anonymous voting
* DAO governance
* Private community polls
* Anonymous surveys
* Whistleblowing systems
* Private participation systems

This project applies that primitive to an on-chain voting system.

---

# Project Architecture

```text
                   ┌─────────────────────┐
                   │      MetaMask       │
                   └──────────┬──────────┘
                              │
                              ▼
                   ┌─────────────────────┐
                   │    Web Frontend     │
                   │      JavaScript     │
                   └──────────┬──────────┘
                              │
             ┌────────────────┴────────────────┐
             │                                 │
             ▼                                 ▼
┌─────────────────────────┐       ┌─────────────────────────┐
│ Semaphore JS Libraries  │       │       Ethers.js         │
│                         │       │                         │
│ Identity                │       │ Ethereum interaction    │
│ Group                   │       │ Contract calls          │
│ ZK Proof Generation     │       │ Transactions             │
└────────────┬────────────┘       └────────────┬────────────┘
             │                                 │
             │                                 ▼
             │                    ┌─────────────────────────┐
             │                    │   AnonymousVoting       │
             │                    │    Solidity Contract    │
             │                    └────────────┬────────────┘
             │                                 │
             │                                 ▼
             │                    ┌─────────────────────────┐
             └───────────────────►│ Semaphore Protocol      │
                                  │                         │
                                  │ Group Membership        │
                                  │ Merkle Tree              │
                                  │ Proof Verification      │
                                  │ Nullifier Handling      │
                                  └─────────────────────────┘
```

---

# Limitations

This implementation is a hackathon prototype and has several deliberate limitations.

### Administrator-controlled eligibility

The administrator is responsible for determining who is eligible to join the voting group.

The protocol does not independently establish real-world identity or eligibility.

### Local identity storage

The Semaphore identity is stored in browser `localStorage`.

Clearing browser storage or losing the stored identity can prevent the participant from recovering the same Semaphore identity unless they have separately backed up the exported identity.

### Centralized administration

The contract currently has a single `owner` address controlling membership administration and poll management.

A production governance system could replace this with a DAO, multisig, institutional credential system, or another decentralized authorization mechanism.

### Prototype status

This project is intended as a demonstration of privacy-preserving voting using Ethereum and Semaphore rather than a production-ready election system.

---

# Demo

A demonstration video showing the complete flow is recommended for the hackathon submission.

The suggested demonstration flow is:

```text
1. Connect wallet
2. Create/load Semaphore identity
3. Submit membership request
4. Approve membership as administrator
5. Create/select a poll
6. Generate the Semaphore ZK proof
7. Cast an anonymous vote
8. Show successful on-chain verification
9. Show updated results
```

**Demo Video:** `https://drive.google.com/file/d/139vaunR7RKpMXiSrrp9ltypIEQBzqK5w/view?usp=sharing`

---

# Hackathon Development

This project was developed during the IITG.eth hackathon as an original implementation focused on applying Ethereum privacy technologies to voting.

The project specifically explores how **Semaphore zero-knowledge membership proofs** can be used to provide anonymous participation while retaining on-chain verification of eligibility and vote validity.

---

# License

This project is released under the MIT License.
