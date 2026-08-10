document.documentElement.classList.add('js-enabled');

import { ethers } from "ethers";
import { Identity } from "@semaphore-protocol/core";
import { Group } from "@semaphore-protocol/group";
import { generateProof } from "@semaphore-protocol/proof";

const CONTRACT_ADDRESS = "0x9295FCF568D6efb246c9F11F95812911fEe89Db6";

const CONTRACT_ABI = [
    "function owner() view returns (address)",
    "function semaphore() view returns (address)",
    "function groupId() view returns (uint256)",
    "function requestToJoin(uint256 identityCommitment) external",
    "function approveMembershipRequest(uint256 identityCommitment) external",
    "function rejectMembershipRequest(uint256 identityCommitment) external",
    "function getPendingMembershipRequests() view returns (uint256[] memory)",
    "function getMembershipRequest(uint256 identityCommitment) view returns (address requester, uint256 requestedAt, bool exists)",
    "function addMember(uint256 identityCommitment) external",
    "function addMembers(uint256[] calldata identityCommitments) external",
    "function getMembers() view returns (uint256[] memory)",
    "function createPoll(string question, string[] options, uint256 startTime, uint256 endTime) external returns (uint256)",
    "function closePoll(uint256 pollId) external",
    "function getPoll(uint256 pollId) view returns (string question, uint256 startTime, uint256 endTime, bool closed, bool exists, uint256 totalVotes, uint256 optionCount)",
    "function getPollOptions(uint256 pollId) view returns (string[] memory)",
    "function getOptionVotes(uint256 pollId, uint256 optionIndex) view returns (uint256)",
    "function getResults(uint256 pollId) view returns (uint256[] memory)",
    "function getPollIds() view returns (uint256[] memory)",
    "function getPollCount() view returns (uint256)",
    "function isPollActive(uint256 pollId) view returns (bool)",
    "function vote((uint256 merkleTreeDepth,uint256 merkleTreeRoot,uint256 nullifier,uint256 message,uint256 scope,uint256[8] points) proof) external"
];

const SEMAPHORE_ABI = [
    "function getGroupAdmin(uint256 groupId) view returns (address)",
    "function getMerkleTreeRoot(uint256 groupId) view returns (uint256)",
    "function getMerkleTreeDepth(uint256 groupId) view returns (uint256)",
    "function getMerkleTreeSize(uint256 groupId) view returns (uint256)",
    "function hasMember(uint256 groupId, uint256 identityCommitment) view returns (bool)"
];

const SEPOLIA_CHAIN_ID = 11155111n;

const JOIN_BUTTON_TEXT = "Request to Join";
const OWNER_JOIN_BUTTON_TEXT = "Add Member";
const CREATE_POLL_BUTTON_TEXT = "Create Poll";
const CLOSE_POLL_BUTTON_TEXT = "Close Poll";
const REFRESH_REQUESTS_BUTTON_TEXT = "Refresh Requests";
const APPROVE_REQUEST_BUTTON_TEXT = "Approve Request";
const REJECT_REQUEST_BUTTON_TEXT = "Reject Request";

const qs = (id) => document.getElementById(id);

const connectWalletBtn = qs("connectWalletBtn");
const createIdentityBtn = qs("createIdentityBtn");
const joinGroupBtn = qs("joinGroupBtn");
const createPollBtn = qs("createPollBtn");
const closePollBtn = qs("closePollBtn");
const refreshPollsBtn = qs("refreshPollsBtn");
const refreshResultsBtn = qs("refreshResultsBtn");
const castVoteBtn = qs("castVoteBtn");
const addMemberBtn = qs("addMemberBtn");
const addMembersBtn = qs("addMembersBtn");

const adminMembershipSection = qs("adminMembershipSection");
const adminPollSection = qs("adminPollSection");

const pollIdInput = qs("pollIdInput");
const pollQuestionInput = qs("pollQuestionInput");
const pollOptionsInput = qs("pollOptionsInput");
const pollStartTimeInput = qs("pollStartTimeInput");
const pollEndTimeInput = qs("pollEndTimeInput");
const memberCommitmentInput = qs("memberCommitmentInput");
const bulkMembersInput = qs("bulkMembersInput");

const walletAddressEl = qs("walletAddress");
const networkNameEl = qs("networkName");
const ownerAddressEl = qs("ownerAddress");
const identityCommitmentEl = qs("identityCommitment");
const groupIdEl = qs("groupId");
const membershipStatusEl = qs("membershipStatus");
const selectedChoiceEl = qs("selectedChoice");
const selectedPollIdEl = qs("selectedPollId");
const selectedPollQuestionEl = qs("selectedPollQuestion");
const selectedPollMetaEl = qs("selectedPollMeta");
const pollVotesTotalEl = qs("pollVotesTotal");
const statusEl = qs("status");

/* Privacy status elements */
const identityCheckIcon = qs("identityCheckIcon");
const identityCheckText = qs("identityCheckText");
const membershipCheckIcon = qs("membershipCheckIcon");
const membershipCheckText = qs("membershipCheckText");
const proofCheckIcon = qs("proofCheckIcon");
const proofCheckText = qs("proofCheckText");
const nullifierCheckIcon = qs("nullifierCheckIcon");
const nullifierCheckText = qs("nullifierCheckText");
const privacyStatusTitle = qs("privacyStatusTitle");
const privacyStatusBadge = qs("privacyStatusBadge");

let provider = null;
let signer = null;
let identity = null;
let semaphoreAddress = null;
let ownerAddress = null;
let walletAddress = null;
let isOwner = false;
let isAlreadyMember = false;
let selectedPollId = null;
let selectedOptionIndex = null;
let currentPoll = null;
let currentPollOptions = [];
let currentPollResults = [];
let currentPollActive = false;
let pollCache = new Map();
let currentChainId = null;
let pendingRequestDetails = [];
let pendingRequestCommitments = [];
let selectedPendingRequestCommitment = null;
let pendingMembershipRequestInfo = null;

const STATUS_TONES = [
    {
        tone: "error",
        pattern: /(failed|error|invalid|not installed|not connected|not ready|required|must be|does not exist|transaction failed|incorrect|reject|refuse|cannot|can't|unable)/i
    },
    {
        tone: "success",
        pattern: /(success|connected|created|loaded|approved|rejected|submitted|cast successfully|added|closed|ready)/i
    },
    {
        tone: "warning",
        pattern: /(please switch|already|pending|wait|select a poll first|join the group first|create or load your semaphore identity first|connect your wallet first|not joined|admin only)/i
    },
    {
        tone: "info",
        pattern: /(generating|submitting|refreshing|loading|checking|processing|updating|verifying)/i
    }
];

function getStatusTone(message) {
    const text = String(message ?? "");
    const found = STATUS_TONES.find(({ pattern }) => pattern.test(text));
    return found ? found.tone : "neutral";
}

function setStatus(message) {
    if (statusEl) {
        const tone = getStatusTone(message);

        statusEl.textContent = message;
        statusEl.dataset.state = tone;
        statusEl.classList.remove("status-flash");

        void statusEl.offsetWidth;

        statusEl.classList.add("status-flash");
    }

    console.log(message);
}

function extractErrorMessage(error, fallback) {
    return (
        error?.shortMessage ||
        error?.reason ||
        error?.error?.reason ||
        error?.data?.message ||
        error?.message ||
        fallback
    );
}

function normalizeCommitments(values) {
    return values.map((value) => BigInt(value.toString()));
}

function promptFallback(inputEl, promptText, defaultValue = "") {
    const currentValue = inputEl?.value?.trim();

    if (currentValue) {
        return currentValue;
    }

    const prompted = window.prompt(promptText, defaultValue);
    return prompted ? prompted.trim() : "";
}

function parseOptions(raw) {
    const options = raw
        .split(/\n|,|;/)
        .map((value) => value.trim())
        .filter(Boolean);

    const deduped = [];

    for (const option of options) {
        if (!deduped.includes(option)) {
            deduped.push(option);
        }
    }

    return deduped;
}

function parseTimestampValue(value, fallbackUnixSeconds) {
    const raw = value?.trim?.() ?? "";

    if (!raw) {
        return fallbackUnixSeconds;
    }

    if (/^\d+$/.test(raw)) {
        return Number(BigInt(raw));
    }

    const parsed = Date.parse(raw);

    if (Number.isNaN(parsed)) {
        throw new Error(`Invalid date/time value: ${raw}`);
    }

    return Math.floor(parsed / 1000);
}

function formatUnixTime(unixSeconds) {
    try {
        return new Date(Number(unixSeconds) * 1000).toLocaleString();
    } catch {
        return String(unixSeconds);
    }
}

function ensureContainer(id, anchorEl = null) {
    let container = qs(id);

    if (container) {
        return container;
    }

    container = document.createElement("div");
    container.id = id;

    if (anchorEl?.insertAdjacentElement) {
        anchorEl.insertAdjacentElement("afterend", container);
    } else {
        document.body.appendChild(container);
    }

    return container;
}

function ensureButton(id, label, anchorEl = null) {
    let button = qs(id);

    if (button) {
        return button;
    }

    button = document.createElement("button");
    button.id = id;
    button.type = "button";
    button.textContent = label;

    if (anchorEl?.insertAdjacentElement) {
        anchorEl.insertAdjacentElement("afterend", button);
    } else {
        document.body.appendChild(button);
    }

    return button;
}

function moveJoinButtonOutOfAdminSection() {
    if (
        joinGroupBtn &&
        adminMembershipSection &&
        adminMembershipSection.contains(joinGroupBtn)
    ) {
        const parent = adminMembershipSection.parentElement;

        if (parent) {
            parent.insertBefore(joinGroupBtn, adminMembershipSection);
        }
    }
}

moveJoinButtonOutOfAdminSection();

const refreshRequestsButton =
    qs("refreshRequestsBtn") ||
    ensureButton(
        "refreshRequestsBtn",
        REFRESH_REQUESTS_BUTTON_TEXT,
        adminMembershipSection
    );

const approveRequestButton =
    qs("approveRequestBtn") ||
    ensureButton(
        "approveRequestBtn",
        APPROVE_REQUEST_BUTTON_TEXT,
        refreshRequestsButton
    );

const rejectRequestButton =
    qs("rejectRequestBtn") ||
    ensureButton(
        "rejectRequestBtn",
        REJECT_REQUEST_BUTTON_TEXT,
        approveRequestButton
    );

function isSepolia() {
    return currentChainId === SEPOLIA_CHAIN_ID;
}

async function requireSepolia() {
    if (!provider) {
        throw new Error("Wallet is not connected.");
    }

    const network = await provider.getNetwork();

    if (network.chainId !== SEPOLIA_CHAIN_ID) {
        throw new Error(
            "Please switch your wallet to Sepolia before using this action."
        );
    }

    return true;
}

function getWriteContract() {
    if (!signer) {
        throw new Error("Wallet is not connected.");
    }

    return new ethers.Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        signer
    );
}

function getReadContract() {
    if (!provider) {
        throw new Error("Provider is not ready.");
    }

    return new ethers.Contract(
        CONTRACT_ADDRESS,
        CONTRACT_ABI,
        provider
    );
}

function getSemaphoreContract(addressOverride = null) {
    const address = addressOverride || semaphoreAddress;

    if (!provider || !address) {
        throw new Error("Semaphore contract is not ready.");
    }

    return new ethers.Contract(
        address,
        SEMAPHORE_ABI,
        provider
    );
}

function getCurrentPollId() {
    if (selectedPollId !== null) {
        return selectedPollId;
    }

    const raw = pollIdInput?.value?.trim?.() || "";

    if (!raw) {
        return null;
    }

    const pollId = BigInt(raw);

    if (pollId < 0n) {
        throw new Error("Poll ID must be non-negative.");
    }

    return pollId;
}

function setCurrentPollId(pollId, updateInput = true) {
    selectedPollId = pollId;

    if (updateInput && pollIdInput) {
        pollIdInput.value =
            pollId === null ? "" : pollId.toString();
    }

    if (selectedPollIdEl) {
        selectedPollIdEl.textContent =
            pollId === null ? "-" : pollId.toString();
    }
}

function setSelectedOption(index) {
    selectedOptionIndex = index;

    if (currentPollOptions[index] !== undefined) {
        if (selectedChoiceEl) {
            selectedChoiceEl.textContent =
                currentPollOptions[index];
        }
    } else if (selectedChoiceEl) {
        selectedChoiceEl.textContent =
            index === null ? "-" : `Option ${index + 1}`;
    }

    syncVoteButton();
}

function clearPollView() {
    currentPoll = null;
    currentPollOptions = [];
    currentPollResults = [];
    currentPollActive = false;
    selectedOptionIndex = null;

    if (selectedPollQuestionEl)
        selectedPollQuestionEl.textContent = "-";

    if (selectedPollMetaEl)
        selectedPollMetaEl.textContent = "-";

    if (pollVotesTotalEl)
        pollVotesTotalEl.textContent = "-";

    if (selectedChoiceEl)
        selectedChoiceEl.textContent = "-";

    renderVoteOptions([]);
    renderResults([]);
}

function renderVoteOptions(options) {
    const container = ensureContainer(
        "pollOptionsContainer",
        castVoteBtn || pollIdInput
    );

    container.innerHTML = "";

    if (!options.length) {
        container.textContent = "No options available.";
        return;
    }

    options.forEach((option, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = option;
        button.disabled =
            !currentPollActive ||
            !isAlreadyMember ||
            !identity ||
            !signer ||
            !isSepolia();

        button.addEventListener("click", () => {
            setSelectedOption(index);
        });

        container.appendChild(button);
    });
}

function syncVoteOptionButtons() {
    const container = qs("pollOptionsContainer");

    if (!container) {
        return;
    }

    const canSelectOption = Boolean(
        signer &&
        identity &&
        isAlreadyMember &&
        currentPoll &&
        currentPoll.exists &&
        currentPollActive &&
        isSepolia()
    );

    const buttons = container.querySelectorAll("button");

    buttons.forEach((button) => {
        button.disabled = !canSelectOption;
    });
}

function renderResults(results) {
    currentPollResults = results;

    const container = ensureContainer(
        "pollResultsContainer",
        refreshResultsBtn || castVoteBtn
    );

    container.innerHTML = "";

    if (!results.length) {
        container.textContent = "No results yet.";
        return;
    }

    results.forEach((count, index) => {
        const row = document.createElement("div");

        row.textContent =
            `${currentPollOptions[index] ?? `Option ${index + 1}`}: ${count.toString()}`;

        container.appendChild(row);
    });
}

function renderPollCards() {
    const container = ensureContainer(
        "pollListContainer",
        pollIdInput || refreshResultsBtn
    );

    container.innerHTML = "";

    const entries = [...pollCache.values()].sort((a, b) => {
        const left = BigInt(a.pollId);
        const right = BigInt(b.pollId);

        return left < right ? -1 : left > right ? 1 : 0;
    });

    if (!entries.length) {
        container.textContent = "No polls created yet.";
        return;
    }

    entries.forEach((poll) => {
        const card = document.createElement("button");

        card.type = "button";
        card.style.display = "block";
        card.style.width = "100%";
        card.style.textAlign = "left";
        card.style.marginBottom = "8px";

        const isSelected =
            selectedPollId !== null &&
            BigInt(selectedPollId) === BigInt(poll.pollId);

        card.textContent =
            `#${poll.pollId} • ${poll.question} • ` +
            `${poll.closed ? "Closed" : poll.active ? "Active" : "Pending"} • ` +
            `${poll.optionCount} options`;

        if (isSelected) {
            card.disabled = true;
        } else {
            card.addEventListener("click", () => {
                selectPoll(BigInt(poll.pollId));
            });
        }

        container.appendChild(card);
    });
}

function renderPendingRequests() {
    const container = ensureContainer(
        "pendingRequestsContainer",
        refreshRequestsButton ||
        adminMembershipSection ||
        joinGroupBtn
    );

    container.innerHTML = "";

    if (!isOwner) {
        container.textContent = "Admin only.";
        return;
    }

    if (!pendingRequestDetails.length) {
        container.textContent = "No pending requests.";
        return;
    }

    pendingRequestDetails.forEach((request) => {
        const row = document.createElement("button");

        row.type = "button";
        row.style.display = "block";
        row.style.width = "100%";
        row.style.textAlign = "left";
        row.style.marginBottom = "8px";

        const isSelected =
            selectedPendingRequestCommitment !== null &&
            BigInt(selectedPendingRequestCommitment) ===
                BigInt(request.commitment);

        row.textContent =
            `Commitment: ${request.commitment.toString()}` +
            (request.requester
                ? ` | Requester: ${request.requester}`
                : "") +
            (request.requestedAt
                ? ` | At: ${formatUnixTime(request.requestedAt)}`
                : "");

        row.addEventListener("click", () => {
            selectedPendingRequestCommitment =
                request.commitment;

            syncRequestActionButtons();
            renderPendingRequests();
        });

        if (isSelected) {
            row.disabled = true;
        }

        container.appendChild(row);
    });
}

function syncRequestActionButtons() {
    const canAdmin = Boolean(
        signer &&
        isOwner &&
        isSepolia()
    );

    if (refreshRequestsButton) {
        refreshRequestsButton.hidden = !canAdmin;
        refreshRequestsButton.disabled = !canAdmin;
    }

    if (approveRequestButton) {
        approveRequestButton.hidden = !canAdmin;
        approveRequestButton.disabled =
            !canAdmin ||
            selectedPendingRequestCommitment === null;
    }

    if (rejectRequestButton) {
        rejectRequestButton.hidden = !canAdmin;
        rejectRequestButton.disabled =
            !canAdmin ||
            selectedPendingRequestCommitment === null;
    }
}

function syncAdminButtons() {
    const canAdmin = Boolean(
        signer &&
        isOwner &&
        isSepolia()
    );

    if (adminMembershipSection) {
        adminMembershipSection.hidden = !canAdmin;
    }

    if (adminPollSection) {
        adminPollSection.hidden = !canAdmin;
    }

    if (joinGroupBtn) {
        if (!signer) {
            joinGroupBtn.disabled = true;
            joinGroupBtn.textContent = JOIN_BUTTON_TEXT;
        } else if (!isSepolia()) {
            joinGroupBtn.disabled = true;
            joinGroupBtn.textContent = "Switch to Sepolia";
        } else if (isOwner) {
            joinGroupBtn.disabled = false;
            joinGroupBtn.textContent =
                OWNER_JOIN_BUTTON_TEXT;
        } else if (isAlreadyMember) {
            joinGroupBtn.disabled = true;
            joinGroupBtn.textContent = "Already Joined";
        } else if (
            pendingMembershipRequestInfo?.exists &&
            walletAddress &&
            pendingMembershipRequestInfo.requester &&
            pendingMembershipRequestInfo.requester.toLowerCase() ===
                walletAddress.toLowerCase()
        ) {
            joinGroupBtn.disabled = true;
            joinGroupBtn.textContent = "Request Pending";
        } else {
            joinGroupBtn.disabled = false;
            joinGroupBtn.textContent = JOIN_BUTTON_TEXT;
        }

        joinGroupBtn.hidden = false;
    }

    if (createPollBtn) {
        createPollBtn.disabled = !canAdmin;
        createPollBtn.textContent =
            CREATE_POLL_BUTTON_TEXT;
    }

    if (closePollBtn) {
        closePollBtn.disabled = !canAdmin;
        closePollBtn.textContent =
            CLOSE_POLL_BUTTON_TEXT;
    }

    if (addMemberBtn) {
        addMemberBtn.disabled = !canAdmin;
    }

    if (addMembersBtn) {
        addMembersBtn.disabled = !canAdmin;
    }

    syncRequestActionButtons();
}

function syncVoteButton() {
    const canVote = Boolean(
        signer &&
        identity &&
        isAlreadyMember &&
        currentPoll &&
        currentPoll.exists &&
        currentPollActive &&
        selectedOptionIndex !== null &&
        isSepolia()
    );

    if (castVoteBtn) {
        castVoteBtn.disabled = !canVote;
    }

    if (refreshResultsBtn) {
        refreshResultsBtn.disabled =
            !signer || !isSepolia();
    }

    syncVoteOptionButtons();
}

function updatePrivacyStatus() {
    const hasIdentity = Boolean(identity);
    const hasMembership = Boolean(isAlreadyMember);

    if (identityCheckIcon) {
        identityCheckIcon.textContent =
            hasIdentity ? "✓" : "○";
    }

    if (identityCheckText) {
        identityCheckText.textContent =
            hasIdentity
                ? "Stored locally for this wallet"
                : "Create or load your Semaphore identity";
    }

    if (membershipCheckIcon) {
        membershipCheckIcon.textContent =
            hasMembership ? "✓" : "○";
    }

    if (membershipCheckText) {
        membershipCheckText.textContent =
            hasMembership
                ? "Eligible to generate voting proofs"
                : "Not yet a member of the voting group";
    }

    if (proofCheckIcon) {
        proofCheckIcon.textContent = "○";
    }

    if (proofCheckText) {
        proofCheckText.textContent =
            hasMembership
                ? "Generated privately when you vote"
                : "Requires Semaphore membership";
    }

    if (nullifierCheckIcon) {
        nullifierCheckIcon.textContent = "✓";
    }

    if (nullifierCheckText) {
        nullifierCheckText.textContent =
            "Semaphore prevents repeated voting within the poll scope";
    }

    if (!hasIdentity) {
        if (privacyStatusTitle) {
            privacyStatusTitle.textContent =
                "Identity not initialized";
        }

        if (privacyStatusBadge) {
            privacyStatusBadge.textContent =
                "Waiting";
        }

        return;
    }

    if (!hasMembership) {
        if (privacyStatusTitle) {
            privacyStatusTitle.textContent =
                "Identity ready · membership required";
        }

        if (privacyStatusBadge) {
            privacyStatusBadge.textContent =
                "Not eligible yet";
        }

        return;
    }

    if (privacyStatusTitle) {
        privacyStatusTitle.textContent =
            "Eligible member · identity protected";
    }

    if (privacyStatusBadge) {
        privacyStatusBadge.textContent =
            "Privacy enabled";
    }
}

async function refreshGroupId() {
    if (!provider) {
        return;
    }

    try {
        const contract = getReadContract();
        const currentGroupId = await contract.groupId();

        if (groupIdEl) {
            groupIdEl.textContent =
                currentGroupId.toString();
        }
    } catch (error) {
        console.error("GROUP ID ERROR:", error);

        if (groupIdEl) {
            groupIdEl.textContent = "-";
        }
    }
}

async function refreshOwnerState() {
    try {
        if (!provider || !signer) {
            isOwner = false;
            ownerAddress = null;

            if (ownerAddressEl) {
                ownerAddressEl.textContent = "-";
            }

            syncAdminButtons();
            syncVoteButton();
            return;
        }

        const contract = getReadContract();
        ownerAddress = await contract.owner();

        if (ownerAddressEl) {
            ownerAddressEl.textContent =
                ownerAddress;
        }

        walletAddress =
            await signer.getAddress();

        isOwner =
            walletAddress.toLowerCase() ===
            ownerAddress.toLowerCase();
    } catch (error) {
        console.error("OWNER CHECK ERROR:", error);

        isOwner = false;
        ownerAddress = null;

        if (ownerAddressEl) {
            ownerAddressEl.textContent = "-";
        }
    }

    syncAdminButtons();
    syncVoteButton();
}

async function refreshMembershipState() {
    try {
        if (!provider || !identity) {
            isAlreadyMember = false;
            pendingMembershipRequestInfo = null;

            if (membershipStatusEl) {
                membershipStatusEl.textContent =
                    "Not joined";
            }

            updatePrivacyStatus();
            syncAdminButtons();
            syncVoteButton();
            return;
        }

        const votingContract =
            getReadContract();

        const groupId =
            await votingContract.groupId();

        semaphoreAddress =
            await votingContract.semaphore();

        if (groupIdEl) {
            groupIdEl.textContent =
                groupId.toString();
        }

        console.log(
            "GROUP ID:",
            groupId.toString()
        );

        console.log(
            "SEMAPHORE ADDRESS:",
            semaphoreAddress
        );

        console.log(
            "IDENTITY COMMITMENT:",
            identity.commitment.toString()
        );

        const semaphore =
            getSemaphoreContract(
                semaphoreAddress
            );

        const member =
            await semaphore.hasMember(
                groupId,
                identity.commitment
            );

        console.log(
            "DIRECT ON-CHAIN HAS MEMBER:",
            member
        );

        isAlreadyMember = member;

        try {
            const request =
                await votingContract.getMembershipRequest(
                    identity.commitment
                );

            pendingMembershipRequestInfo = {
                requester:
                    request.requester,
                requestedAt:
                    BigInt(
                        request.requestedAt.toString()
                    ),
                exists:
                    request.exists
            };
        } catch {
            pendingMembershipRequestInfo = null;
        }

        if (membershipStatusEl) {
            if (member) {
                membershipStatusEl.textContent =
                    "Already joined";
            } else if (
                pendingMembershipRequestInfo?.exists &&
                walletAddress &&
                pendingMembershipRequestInfo.requester &&
                pendingMembershipRequestInfo.requester.toLowerCase() ===
                    walletAddress.toLowerCase()
            ) {
                membershipStatusEl.textContent =
                    "Request pending";
            } else if (
                pendingMembershipRequestInfo?.exists
            ) {
                membershipStatusEl.textContent =
                    "Pending approval";
            } else {
                membershipStatusEl.textContent =
                    "Not joined";
            }
        }
    } catch (error) {
        console.error(
            "MEMBERSHIP CHECK ERROR:",
            error
        );

        isAlreadyMember = false;
        pendingMembershipRequestInfo = null;

        if (membershipStatusEl) {
            membershipStatusEl.textContent =
                "Membership check failed";
        }
    }

    updatePrivacyStatus();
    syncAdminButtons();
    syncVoteButton();
}

async function refreshPendingRequests() {
    try {
        if (!provider || !isOwner) {
            pendingRequestDetails = [];
            pendingRequestCommitments = [];
            selectedPendingRequestCommitment = null;

            renderPendingRequests();
            syncRequestActionButtons();

            return;
        }

        const contract =
            getReadContract();

        const pending =
            await contract.getPendingMembershipRequests();

        const commitments =
            pending.map((value) =>
                BigInt(value.toString())
            );

        const details =
            await Promise.all(
                commitments.map(
                    async (commitment) => {
                        try {
                            const request =
                                await contract.getMembershipRequest(
                                    commitment
                                );

                            return {
                                commitment,
                                requester:
                                    request.requester,
                                requestedAt:
                                    BigInt(
                                        request.requestedAt.toString()
                                    ),
                                exists:
                                    request.exists
                            };
                        } catch {
                            return {
                                commitment,
                                requester: null,
                                requestedAt: null,
                                exists: true
                            };
                        }
                    }
                )
            );

        pendingRequestDetails =
            details.filter(
                (request) => request.exists
            );

        pendingRequestCommitments =
            pendingRequestDetails.map(
                (request) => request.commitment
            );

        if (
            selectedPendingRequestCommitment !== null &&
            !pendingRequestCommitments.some(
                (value) =>
                    BigInt(value.toString()) ===
                    BigInt(
                        selectedPendingRequestCommitment
                    )
            )
        ) {
            selectedPendingRequestCommitment =
                pendingRequestCommitments[0] ??
                null;
        }

        if (
            selectedPendingRequestCommitment === null &&
            pendingRequestCommitments.length > 0
        ) {
            selectedPendingRequestCommitment =
                pendingRequestCommitments[0];
        }

        renderPendingRequests();
        syncRequestActionButtons();
    } catch (error) {
        console.error(
            "PENDING REQUESTS ERROR:",
            error
        );

        pendingRequestDetails = [];
        pendingRequestCommitments = [];
        selectedPendingRequestCommitment = null;

        if (isOwner) {
            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to load pending membership requests."
                )
            );
        }

        renderPendingRequests();
        syncRequestActionButtons();
    }
}

async function refreshGroupTreeDiagnostics() {
    try {
        if (!provider || !identity) {
            return;
        }

        const votingContract =
            getReadContract();

        const groupId =
            await votingContract.groupId();

        const semaphoreAddr =
            await votingContract.semaphore();

        const semaphore =
            getSemaphoreContract(
                semaphoreAddr
            );

        const [
            root,
            depth,
            size
        ] = await Promise.all([
            semaphore.getMerkleTreeRoot(groupId),
            semaphore.getMerkleTreeDepth(groupId),
            semaphore.getMerkleTreeSize(groupId)
        ]);

        console.log(
            "ON-CHAIN MERKLE ROOT:",
            root.toString()
        );

        console.log(
            "ON-CHAIN MERKLE DEPTH:",
            depth.toString()
        );

        console.log(
            "ON-CHAIN MERKLE SIZE:",
            size.toString()
        );
    } catch (error) {
        console.error(
            "TREE DIAGNOSTICS ERROR:",
            error
        );
    }
}

async function loadPoll(pollId) {
    const contract =
        getReadContract();

    const [
        question,
        startTime,
        endTime,
        closed,
        exists,
        totalVotes,
        optionCount
    ] = await contract.getPoll(pollId);

    if (!exists) {
        throw new Error(
            "Poll does not exist."
        );
    }

    const options =
        await contract.getPollOptions(
            pollId
        );

    const results =
        await contract.getResults(
            pollId
        );

    const active =
        await contract.isPollActive(
            pollId
        );

    const poll = {
        pollId:
            pollId.toString(),

        question,

        startTime:
            BigInt(
                startTime.toString()
            ),

        endTime:
            BigInt(
                endTime.toString()
            ),

        closed,

        exists,

        totalVotes:
            BigInt(
                totalVotes.toString()
            ),

        optionCount:
            Number(optionCount),

        options,

        results,

        active
    };

    pollCache.set(
        poll.pollId,
        poll
    );

    return poll;
}

async function refreshPolls() {
    try {
        if (!provider) {
            return;
        }

        const contract =
            getReadContract();

        const ids =
            await contract.getPollIds();

        pollCache = new Map();

        for (const rawId of ids) {
            const pollId =
                BigInt(
                    rawId.toString()
                );

            try {
                await loadPoll(
                    pollId
                );
            } catch (error) {
                console.error(
                    `Failed to load poll ${pollId.toString()}:`,
                    error
                );
            }
        }

        renderPollCards();

        if (
            selectedPollId === null &&
            ids.length > 0
        ) {
            await selectPoll(
                BigInt(
                    ids[
                        ids.length - 1
                    ].toString()
                ),
                true
            );
        } else if (
            selectedPollId !== null
        ) {
            await refreshSelectedPoll(
                false
            );
        } else {
            clearPollView();
        }
    } catch (error) {
        console.error(
            "POLL REFRESH ERROR:",
            error
        );

        setStatus(
            extractErrorMessage(
                error,
                "Failed to refresh polls."
            )
        );
    }
}

function updatePollMetaDisplay(poll) {
    if (selectedPollIdEl) {
        selectedPollIdEl.textContent =
            poll.pollId;
    }

    if (selectedPollQuestionEl) {
        selectedPollQuestionEl.textContent =
            poll.question;
    }

    if (selectedPollMetaEl) {
        selectedPollMetaEl.textContent =
            `Starts: ${formatUnixTime(poll.startTime)} | ` +
            `Ends: ${formatUnixTime(poll.endTime)} | ` +
            `${poll.closed
                ? "Closed"
                : poll.active
                    ? "Active"
                    : "Pending"} | ` +
            `Votes: ${poll.totalVotes.toString()} | ` +
            `Options: ${poll.optionCount}`;
    }

    if (pollVotesTotalEl) {
        pollVotesTotalEl.textContent =
            poll.totalVotes.toString();
    }
}

async function refreshSelectedPoll(
    updateCards = true
) {
    try {
        const pollId =
            getCurrentPollId();

        if (pollId === null) {
            clearPollView();
            syncVoteButton();

            if (updateCards) {
                renderPollCards();
            }

            return;
        }

        const poll =
            await loadPoll(
                pollId
            );

        currentPoll = poll;

        currentPollOptions =
            poll.options;

        currentPollResults =
            poll.results;

        currentPollActive =
            poll.active;

        updatePollMetaDisplay(
            poll
        );

        renderVoteOptions(
            poll.options
        );

        renderResults(
            poll.results
        );

        if (pollIdInput) {
            pollIdInput.value =
                poll.pollId;
        }

        if (selectedPollIdEl) {
            selectedPollIdEl.textContent =
                poll.pollId;
        }

        if (
            selectedOptionIndex !== null &&
            selectedOptionIndex >=
                poll.options.length
        ) {
            selectedOptionIndex =
                null;

            if (selectedChoiceEl) {
                selectedChoiceEl.textContent =
                    "-";
            }
        }

        syncVoteButton();

        if (updateCards) {
            renderPollCards();
        }
    } catch (error) {
        console.error(
            "SELECTED POLL ERROR:",
            error
        );

        clearPollView();

        setStatus(
            extractErrorMessage(
                error,
                "Failed to refresh selected poll."
            )
        );

        syncVoteButton();
    }
}

async function selectPoll(
    pollId,
    updateCards = true
) {
    setCurrentPollId(
        pollId
    );

    selectedOptionIndex = null;

    if (selectedChoiceEl) {
        selectedChoiceEl.textContent =
            "-";
    }

    await refreshSelectedPoll(
        updateCards
    );
}

async function refreshAllState() {
    await refreshOwnerState();
    await refreshGroupId();
    await refreshMembershipState();
    await refreshPendingRequests();
    await refreshPolls();
    await refreshGroupTreeDiagnostics();

    syncAdminButtons();
    syncVoteButton();
}

async function requestJoinFlow() {
    try {
        if (!signer) {
            setStatus(
                "Connect your wallet first."
            );
            return;
        }

        await requireSepolia();

        if (isOwner) {
            let commitment = null;

            const manualCommitment =
                memberCommitmentInput?.value?.trim?.();

            if (manualCommitment) {
                commitment =
                    manualCommitment;
            } else if (identity) {
                commitment =
                    identity.commitment.toString();
            } else {
                const prompted =
                    window.prompt(
                        "Enter identity commitment to add:"
                    );

                if (!prompted?.trim()) {
                    setStatus(
                        "Identity commitment is required."
                    );
                    return;
                }

                commitment =
                    prompted.trim();
            }

            const contract =
                getWriteContract();

            const tx =
                await contract.addMember(
                    BigInt(commitment)
                );

            setStatus(
                `addMember transaction sent: ${tx.hash}`
            );

            const receipt =
                await tx.wait();

            if (receipt.status === 1) {
                setStatus(
                    "Member added to the Semaphore group."
                );

                await refreshMembershipState();
                await refreshPendingRequests();
                await refreshGroupTreeDiagnostics();
                await refreshPolls();
            } else {
                setStatus(
                    "Transaction failed."
                );
            }

            return;
        }

        if (!identity) {
            setStatus(
                "Create or load your Semaphore identity first."
            );
            return;
        }

        if (isAlreadyMember) {
            setStatus(
                "You are already a member."
            );
            return;
        }

        if (
            pendingMembershipRequestInfo?.exists &&
            walletAddress &&
            pendingMembershipRequestInfo.requester &&
            pendingMembershipRequestInfo.requester.toLowerCase() ===
                walletAddress.toLowerCase()
        ) {
            setStatus(
                "Your request is already pending."
            );
            return;
        }

        const contract =
            getWriteContract();

        const tx =
            await contract.requestToJoin(
                BigInt(
                    identity.commitment.toString()
                )
            );

        setStatus(
            `requestToJoin transaction sent: ${tx.hash}`
        );

        const receipt =
            await tx.wait();

        if (receipt.status === 1) {
            setStatus(
                "Join request submitted successfully."
            );

            await refreshMembershipState();
            await refreshPendingRequests();
        } else {
            setStatus(
                "Transaction failed."
            );
        }
    } catch (error) {
        console.error(error);

        setStatus(
            extractErrorMessage(
                error,
                "Failed to process membership action."
            )
        );
    }
}

async function approveSelectedRequest() {
    try {
        if (!signer) {
            setStatus(
                "Connect your wallet first."
            );
            return;
        }

        await requireSepolia();

        if (!isOwner) {
            setStatus(
                "Only the admin can approve requests."
            );
            return;
        }

        let commitment =
            selectedPendingRequestCommitment;

        if (commitment === null) {
            const raw =
                window.prompt(
                    "Enter commitment to approve:"
                );

            if (!raw?.trim()) {
                setStatus(
                    "Commitment is required."
                );
                return;
            }

            commitment =
                BigInt(raw.trim());
        }

        const contract =
            getWriteContract();

        const tx =
            await contract.approveMembershipRequest(
                commitment
            );

        setStatus(
            `approveMembershipRequest transaction sent: ${tx.hash}`
        );

        const receipt =
            await tx.wait();

        if (receipt.status === 1) {
            setStatus(
                "Membership request approved."
            );

            selectedPendingRequestCommitment =
                null;

            await refreshMembershipState();
            await refreshPendingRequests();
            await refreshGroupTreeDiagnostics();
            await refreshPolls();
        } else {
            setStatus(
                "Transaction failed."
            );
        }
    } catch (error) {
        console.error(error);

        setStatus(
            extractErrorMessage(
                error,
                "Failed to approve request."
            )
        );
    }
}

async function rejectSelectedRequest() {
    try {
        if (!signer) {
            setStatus(
                "Connect your wallet first."
            );
            return;
        }

        await requireSepolia();

        if (!isOwner) {
            setStatus(
                "Only the admin can reject requests."
            );
            return;
        }

        let commitment =
            selectedPendingRequestCommitment;

        if (commitment === null) {
            const raw =
                window.prompt(
                    "Enter commitment to reject:"
                );

            if (!raw?.trim()) {
                setStatus(
                    "Commitment is required."
                );
                return;
            }

            commitment =
                BigInt(raw.trim());
        }

        const contract =
            getWriteContract();

        const tx =
            await contract.rejectMembershipRequest(
                commitment
            );

        setStatus(
            `rejectMembershipRequest transaction sent: ${tx.hash}`
        );

        const receipt =
            await tx.wait();

        if (receipt.status === 1) {
            setStatus(
                "Membership request rejected."
            );

            selectedPendingRequestCommitment =
                null;

            await refreshMembershipState();
            await refreshPendingRequests();
        } else {
            setStatus(
                "Transaction failed."
            );
        }
    } catch (error) {
        console.error(error);

        setStatus(
            extractErrorMessage(
                error,
                "Failed to reject request."
            )
        );
    }
}

connectWalletBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!window.ethereum) {
                setStatus(
                    "MetaMask is not installed."
                );
                return;
            }

            provider =
                new ethers.BrowserProvider(
                    window.ethereum
                );

            await provider.send(
                "eth_requestAccounts",
                []
            );

            signer =
                await provider.getSigner();

            const address =
                await signer.getAddress();

            const network =
                await provider.getNetwork();

            currentChainId = network.chainId;

            walletAddress =
                address;

            if (walletAddressEl) {
                walletAddressEl.textContent =
                    address;
            }

            if (networkNameEl) {
                networkNameEl.textContent =
                    network.name ||
                    `chainId ${network.chainId}`;
            }

            if (
                network.chainId !==
                SEPOLIA_CHAIN_ID
            ) {
                setStatus(
                    "Wallet connected, but please switch to Sepolia."
                );
            } else {
                setStatus(
                    "Wallet connected."
                );
            }

            identity = null;

            if (identityCommitmentEl) {
                identityCommitmentEl.textContent =
                    "-";
            }

            if (membershipStatusEl) {
                membershipStatusEl.textContent =
                    "Not joined";
            }

            if (ownerAddressEl) {
                ownerAddressEl.textContent =
                    "-";
            }

            semaphoreAddress = null;
            selectedOptionIndex = null;
            selectedPendingRequestCommitment =
                null;
            pendingMembershipRequestInfo =
                null;

            setCurrentPollId(
                null,
                true
            );

            updatePrivacyStatus();

            await refreshAllState();
        } catch (error) {
            console.error(error);

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to connect wallet."
                )
            );
        }
    }
);

if (window.ethereum) {
    window.ethereum.on("chainChanged", async () => {
        try {
            if (!provider) {
                return;
            }

            const network =
                await provider.getNetwork();

            currentChainId =
                network.chainId;

            if (networkNameEl) {
                networkNameEl.textContent =
                    network.name ||
                    `chainId ${network.chainId}`;
            }

            await refreshAllState();

            if (network.chainId !== SEPOLIA_CHAIN_ID) {
                setStatus(
                    "Please switch your wallet to Sepolia."
                );
            } else {
                setStatus(
                    "Network changed to Sepolia."
                );
            }
        } catch (error) {
            console.error(
                "CHAIN CHANGE ERROR:",
                error
            );
        }
    });

    window.ethereum.on("accountsChanged", async () => {
        window.location.reload();
    });
}

createIdentityBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!signer) {
                setStatus(
                    "Connect your wallet first."
                );
                return;
            }

            await requireSepolia();

            const currentWallet =
                walletAddress ||
                (await signer.getAddress());

            const identityStorageKey =
                `semaphoreIdentity_${currentWallet.toLowerCase()}`;

            const savedPrivateKey =
                localStorage.getItem(
                    identityStorageKey
                );

            if (savedPrivateKey) {
                identity =
                    Identity.import(
                        savedPrivateKey
                    );

                if (identityCommitmentEl) {
                    identityCommitmentEl.textContent =
                        identity.commitment.toString();
                }

                setStatus(
                    "Existing Semaphore identity loaded for this wallet."
                );
            } else {
                identity =
                    new Identity();

                localStorage.setItem(
                    identityStorageKey,
                    identity.export()
                );

                if (identityCommitmentEl) {
                    identityCommitmentEl.textContent =
                        identity.commitment.toString();
                }

                setStatus(
                    "New Semaphore identity created for this wallet."
                );
            }

            updatePrivacyStatus();

            await refreshOwnerState();
            await refreshMembershipState();
            await refreshPendingRequests();
            await refreshGroupTreeDiagnostics();

            syncAdminButtons();
            syncVoteButton();
        } catch (error) {
            console.error(error);

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to create/load Semaphore identity."
                )
            );
        }
    }
);

joinGroupBtn?.addEventListener(
    "click",
    requestJoinFlow
);

refreshRequestsButton?.addEventListener(
    "click",
    async () => {
        await refreshPendingRequests();
    }
);

approveRequestButton?.addEventListener(
    "click",
    async () => {
        await approveSelectedRequest();
    }
);

rejectRequestButton?.addEventListener(
    "click",
    async () => {
        await rejectSelectedRequest();
    }
);

addMemberBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!signer) {
                setStatus(
                    "Connect your wallet first."
                );
                return;
            }

            await requireSepolia();

            if (!isOwner) {
                setStatus(
                    "Only the admin can add members."
                );
                return;
            }

            const raw =
                memberCommitmentInput?.value?.trim?.();

            if (!raw) {
                setStatus(
                    "Enter an identity commitment."
                );
                return;
            }

            let commitment;

            try {
                commitment = BigInt(raw);
            } catch {
                setStatus(
                    "Invalid identity commitment."
                );
                return;
            }

            if (commitment < 0n) {
                setStatus(
                    "Identity commitment must be non-negative."
                );
                return;
            }

            const contract =
                getWriteContract();

            const tx =
                await contract.addMember(
                    commitment
                );

            setStatus(
                `addMember transaction sent: ${tx.hash}`
            );

            const receipt =
                await tx.wait();

            if (receipt.status === 1) {
                setStatus(
                    "Member added to the Semaphore group."
                );

                if (memberCommitmentInput) {
                    memberCommitmentInput.value = "";
                }

                await refreshMembershipState();
                await refreshPendingRequests();
                await refreshGroupTreeDiagnostics();
                await refreshPolls();
            } else {
                setStatus(
                    "Transaction failed."
                );
            }
        } catch (error) {
            console.error(
                "ADD MEMBER ERROR:",
                error
            );

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to add member."
                )
            );
        }
    }
);

addMembersBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!signer) {
                setStatus(
                    "Connect your wallet first."
                );
                return;
            }

            await requireSepolia();

            if (!isOwner) {
                setStatus(
                    "Only the admin can add members."
                );
                return;
            }

            const raw =
                promptFallback(
                    bulkMembersInput,
                    "Enter identity commitments separated by commas or new lines:"
                );

            const commitments =
                parseOptions(raw).map(
                    (value) => BigInt(value)
                );

            if (!commitments.length) {
                setStatus(
                    "Enter at least one identity commitment."
                );
                return;
            }

            const contract =
                getWriteContract();

            const tx =
                await contract.addMembers(
                    commitments
                );

            setStatus(
                `addMembers transaction sent: ${tx.hash}`
            );

            const receipt =
                await tx.wait();

            if (receipt.status === 1) {
                setStatus(
                    "Members added to the Semaphore group."
                );

                await refreshMembershipState();
                await refreshPendingRequests();
                await refreshGroupTreeDiagnostics();
                await refreshPolls();
            } else {
                setStatus(
                    "Transaction failed."
                );
            }
        } catch (error) {
            console.error(error);

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to add members."
                )
            );
        }
    }
);

createPollBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!signer) {
                setStatus(
                    "Connect your wallet first."
                );
                return;
            }

            await requireSepolia();

            if (!isOwner) {
                setStatus(
                    "Only the admin can create polls."
                );
                return;
            }

            const question =
                promptFallback(
                    pollQuestionInput,
                    "Enter the poll question:"
                );

            if (!question) {
                setStatus(
                    "Poll question is required."
                );
                return;
            }

            const optionsRaw =
                promptFallback(
                    pollOptionsInput,
                    "Enter poll options separated by commas or new lines:",
                    "Option 1, Option 2"
                );

            const options =
                parseOptions(optionsRaw);

            if (options.length < 2) {
                setStatus(
                    "At least 2 options are required."
                );
                return;
            }

            const now =
                Math.floor(
                    Date.now() / 1000
                );

            const startTime =
                parseTimestampValue(
                    pollStartTimeInput?.value,
                    now
                );

            const endTime =
                parseTimestampValue(
                    pollEndTimeInput?.value,
                    now + 24 * 60 * 60
                );

            if (endTime <= startTime) {
                throw new Error(
                    "End time must be after start time."
                );
            }

            if (endTime <= now) {
                throw new Error(
                    "End time must be in the future."
                );
            }

            const contract =
                getWriteContract();

            const tx =
                await contract.createPoll(
                    question,
                    options,
                    BigInt(startTime),
                    BigInt(endTime)
                );

            setStatus(
                `createPoll transaction sent: ${tx.hash}`
            );

            const receipt =
                await tx.wait();

            if (receipt.status === 1) {
                setStatus(
                    "Poll created successfully."
                );

                await refreshPolls();
            } else {
                setStatus(
                    "Transaction failed."
                );
            }
        } catch (error) {
            console.error(error);

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to create poll."
                )
            );
        }
    }
);

closePollBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!signer) {
                setStatus(
                    "Connect your wallet first."
                );
                return;
            }

            await requireSepolia();

            if (!isOwner) {
                setStatus(
                    "Only the admin can close polls."
                );
                return;
            }

            const pollId =
                getCurrentPollId();

            if (pollId === null) {
                const raw =
                    window.prompt(
                        "Enter poll ID to close:"
                    );

                if (!raw?.trim()) {
                    setStatus(
                        "Poll ID is required."
                    );
                    return;
                }

                setCurrentPollId(
                    BigInt(raw.trim())
                );
            }

            const contract =
                getWriteContract();

            const tx =
                await contract.closePoll(
                    getCurrentPollId()
                );

            setStatus(
                `closePoll transaction sent: ${tx.hash}`
            );

            const receipt =
                await tx.wait();

            if (receipt.status === 1) {
                setStatus(
                    "Poll closed successfully."
                );

                await refreshPolls();
            } else {
                setStatus(
                    "Transaction failed."
                );
            }
        } catch (error) {
            console.error(error);

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to close poll."
                )
            );
        }
    }
);

pollIdInput?.addEventListener(
    "change",
    async () => {
        try {
            const raw =
                pollIdInput.value.trim();

            if (!raw) {
                setCurrentPollId(
                    null
                );

                clearPollView();
                syncVoteButton();
                renderPollCards();

                return;
            }

            setCurrentPollId(
                BigInt(raw)
            );

            selectedOptionIndex = null;

            await refreshSelectedPoll();
        } catch (error) {
            console.error(error);

            setStatus(
                extractErrorMessage(
                    error,
                    "Invalid poll ID."
                )
            );
        }
    }
);

refreshPollsBtn?.addEventListener(
    "click",
    async () => {
        await refreshPolls();
    }
);

refreshResultsBtn?.addEventListener(
    "click",
    async () => {
        await refreshSelectedPoll();
    }
);

castVoteBtn?.addEventListener(
    "click",
    async () => {
        try {
            if (!signer) {
                setStatus(
                    "Connect your wallet first."
                );
                return;
            }

            await requireSepolia();

            if (!identity) {
                setStatus(
                    "Create or load your Semaphore identity first."
                );
                return;
            }

            if (!isAlreadyMember) {
                setStatus(
                    "Join the group first."
                );
                return;
            }

            if (
                selectedOptionIndex === null
            ) {
                setStatus(
                    "Choose an option first."
                );
                return;
            }

            const pollId =
                getCurrentPollId();

            if (pollId === null) {
                setStatus(
                    "Select a poll first."
                );
                return;
            }

            const contract =
                getWriteContract();

            const votingGroupId =
                await contract.groupId();

            const semaphoreAddr =
                await contract.semaphore();

            semaphoreAddress =
                semaphoreAddr;

            const semaphoreContract =
                getSemaphoreContract(
                    semaphoreAddr
                );

            const [
                stillMember,
                onChainRoot,
                onChainDepth,
                onChainSize
            ] = await Promise.all([
                semaphoreContract.hasMember(
                    votingGroupId,
                    identity.commitment
                ),

                semaphoreContract.getMerkleTreeRoot(
                    votingGroupId
                ),

                semaphoreContract.getMerkleTreeDepth(
                    votingGroupId
                ),

                semaphoreContract.getMerkleTreeSize(
                    votingGroupId
                )
            ]);

            console.log(
                "DIRECT MEMBERSHIP BEFORE PROOF:",
                stillMember
            );

            console.log(
                "ON-CHAIN MERKLE ROOT:",
                onChainRoot.toString()
            );

            console.log(
                "ON-CHAIN MERKLE DEPTH:",
                onChainDepth.toString()
            );

            console.log(
                "ON-CHAIN MERKLE SIZE:",
                onChainSize.toString()
            );

            const members =
                await contract.getMembers();

            const group =
                new Group(
                    normalizeCommitments(
                        members
                    )
                );

            const treeDepth =
                Number(
                    onChainDepth.toString()
                );

            const voteMessage =
                BigInt(
                    selectedOptionIndex
                );

            const scope =
                BigInt(
                    pollId.toString()
                );

            setStatus(
                "Generating zero-knowledge proof: proving group membership without revealing your identity..."
            );

            if (proofCheckIcon) {
                proofCheckIcon.textContent =
                    "◌";
            }

            if (proofCheckText) {
                proofCheckText.textContent =
                    "Generating ZK proof of Semaphore group membership...";
            }

            if (castVoteBtn) {
                castVoteBtn.disabled =
                    true;
            }

            if (refreshResultsBtn) {
                refreshResultsBtn.disabled =
                    true;
            }

            const proof =
                await generateProof(
                    identity,
                    group,
                    voteMessage,
                    scope,
                    treeDepth
                );

            if (proofCheckIcon) {
                proofCheckIcon.textContent =
                    "✓";
            }

            if (proofCheckText) {
                proofCheckText.textContent =
                    "Valid proof generated without revealing the member identity";
            }

            console.log(
                "SEMAPHORE PRIVACY PROOF:",
                {
                    groupId:
                        votingGroupId.toString(),

                    pollScope:
                        proof.scope.toString(),

                    voteMessage:
                        proof.message.toString(),

                    merkleTreeRoot:
                        proof.merkleTreeRoot.toString(),

                    nullifier:
                        proof.nullifier.toString()
                }
            );

            const solidityProof = [
                BigInt(
                    proof.merkleTreeDepth
                ),

                BigInt(
                    proof.merkleTreeRoot
                ),

                BigInt(
                    proof.nullifier
                ),

                BigInt(
                    proof.message
                ),

                BigInt(
                    proof.scope
                ),

                proof.points.map(
                    (p) => BigInt(p)
                )
            ];

            console.log(
                "PROOF BEING SENT TO CONTRACT:",
                solidityProof
            );

            setStatus(
                "Submitting verified anonymous vote..."
            );

            const tx =
                await contract.vote(
                    solidityProof
                );

            setStatus(
                `Vote transaction sent: ${tx.hash}`
            );

            const receipt =
                await tx.wait();

            if (receipt.status === 1) {
                setStatus(
                    "Anonymous vote cast successfully."
                );

                selectedOptionIndex =
                    null;

                if (selectedChoiceEl) {
                    selectedChoiceEl.textContent =
                        "-";
                }

                await refreshSelectedPoll();
            } else {
                setStatus(
                    "Vote transaction failed."
                );
            }
        } catch (error) {
            console.error(
                "FULL VOTE ERROR:",
                error
            );

            setStatus(
                extractErrorMessage(
                    error,
                    "Failed to cast anonymous vote."
                )
            );
        } finally {
            syncVoteButton();
        }
    }
);

async function bootstrap() {
    document.body?.classList.add(
        "is-ready"
    );

    syncAdminButtons();
    syncVoteButton();
    updatePrivacyStatus();

    if (selectedPollIdEl)
        selectedPollIdEl.textContent = "-";

    if (ownerAddressEl)
        ownerAddressEl.textContent = "-";

    if (selectedPollQuestionEl)
        selectedPollQuestionEl.textContent = "-";

    if (selectedPollMetaEl)
        selectedPollMetaEl.textContent = "-";

    if (pollVotesTotalEl)
        pollVotesTotalEl.textContent = "-";

    if (identityCommitmentEl)
        identityCommitmentEl.textContent = "-";

    if (groupIdEl)
        groupIdEl.textContent = "-";

    if (membershipStatusEl)
        membershipStatusEl.textContent = "Not joined";

    if (selectedChoiceEl)
        selectedChoiceEl.textContent = "-";

    await refreshGroupId();
    await refreshPolls();
    await refreshPendingRequests();
}

bootstrap().catch((error) => {
    console.error(
        "BOOTSTRAP ERROR:",
        error
    );

    setStatus(
        extractErrorMessage(
            error,
            "Failed to initialize app."
        )
    );
});