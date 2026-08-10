// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "@semaphore-protocol/contracts/interfaces/ISemaphore.sol";

contract AnonymousVoting {
    ISemaphore public semaphore;
    address public owner;
    uint256 public groupId;

    uint256[] private members;
    mapping(uint256 => bool) private memberExists;

    struct MembershipRequest {
        address requester;
        uint256 requestedAt;
        bool exists;
    }

    uint256[] private pendingRequestCommitments;
    mapping(uint256 => uint256) private pendingRequestIndexPlusOne;
    mapping(uint256 => MembershipRequest) private membershipRequests;

    struct Poll {
        string question;
        string[] options;
        uint256 startTime;
        uint256 endTime;
        bool closed;
        bool exists;
        uint256 totalVotes;
    }

    uint256 private nextPollId = 1;
    uint256[] private pollIds;
    mapping(uint256 => Poll) private polls;
    mapping(uint256 => mapping(uint256 => uint256)) private optionVotes;

    event OwnershipTransferred(
        address indexed previousOwner,
        address indexed newOwner
    );

    event MemberAdded(
        uint256 indexed identityCommitment
    );

    event MembershipRequested(
        uint256 indexed identityCommitment,
        address indexed requester
    );

    event MembershipApproved(
        uint256 indexed identityCommitment,
        address indexed requester
    );

    event MembershipRejected(
        uint256 indexed identityCommitment,
        address indexed requester
    );

    event PollCreated(
        uint256 indexed pollId,
        string question,
        uint256 optionCount,
        uint256 startTime,
        uint256 endTime
    );

    event PollClosed(
        uint256 indexed pollId
    );

    event VoteCast(
        uint256 indexed pollId,
        uint256 indexed optionIndex
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only admin");
        _;
    }

    constructor(address _semaphore) {
        require(_semaphore != address(0), "Invalid Semaphore address");

        owner = msg.sender;
        semaphore = ISemaphore(_semaphore);
        groupId = semaphore.createGroup(address(this));

        emit OwnershipTransferred(
            address(0),
            msg.sender
        );
    }

    function transferOwnership(
        address newOwner
    ) external onlyOwner {
        require(
            newOwner != address(0),
            "Invalid new owner"
        );

        emit OwnershipTransferred(
            owner,
            newOwner
        );

        owner = newOwner;
    }

    function requestToJoin(
        uint256 identityCommitment
    ) external {
        require(
            identityCommitment != 0,
            "Invalid identity commitment"
        );

        require(
            !memberExists[identityCommitment],
            "Member already exists"
        );

        require(
            !membershipRequests[identityCommitment].exists,
            "Request already pending"
        );

        membershipRequests[identityCommitment] = MembershipRequest({
            requester: msg.sender,
            requestedAt: block.timestamp,
            exists: true
        });

        pendingRequestCommitments.push(identityCommitment);

        pendingRequestIndexPlusOne[identityCommitment] =
            pendingRequestCommitments.length;

        emit MembershipRequested(
            identityCommitment,
            msg.sender
        );
    }

    function approveMembershipRequest(
        uint256 identityCommitment
    ) external onlyOwner {
        require(
            membershipRequests[identityCommitment].exists,
            "Request does not exist"
        );

        require(
            !memberExists[identityCommitment],
            "Member already exists"
        );

        MembershipRequest memory request =
            membershipRequests[identityCommitment];

        semaphore.addMember(
            groupId,
            identityCommitment
        );

        members.push(identityCommitment);
        memberExists[identityCommitment] = true;

        _removePendingRequest(identityCommitment);

        delete membershipRequests[identityCommitment];

        emit MemberAdded(
            identityCommitment
        );

        emit MembershipApproved(
            identityCommitment,
            request.requester
        );
    }

    function rejectMembershipRequest(
        uint256 identityCommitment
    ) external onlyOwner {
        require(
            membershipRequests[identityCommitment].exists,
            "Request does not exist"
        );

        MembershipRequest memory request =
            membershipRequests[identityCommitment];

        _removePendingRequest(
            identityCommitment
        );

        delete membershipRequests[identityCommitment];

        emit MembershipRejected(
            identityCommitment,
            request.requester
        );
    }

    function getPendingMembershipRequests()
        external
        view
        returns (uint256[] memory)
    {
        return pendingRequestCommitments;
    }

    function getMembershipRequest(
        uint256 identityCommitment
    )
        external
        view
        returns (
            address requester,
            uint256 requestedAt,
            bool exists
        )
    {
        MembershipRequest storage request =
            membershipRequests[identityCommitment];

        return (
            request.requester,
            request.requestedAt,
            request.exists
        );
    }

    function _removePendingRequest(
        uint256 identityCommitment
    ) internal {
        uint256 indexPlusOne =
            pendingRequestIndexPlusOne[
                identityCommitment
            ];

        if (indexPlusOne == 0) {
            return;
        }

        uint256 index = indexPlusOne - 1;
        uint256 lastIndex =
            pendingRequestCommitments.length - 1;

        if (index != lastIndex) {
            uint256 lastCommitment =
                pendingRequestCommitments[lastIndex];

            pendingRequestCommitments[index] =
                lastCommitment;

            pendingRequestIndexPlusOne[
                lastCommitment
            ] = index + 1;
        }

        pendingRequestCommitments.pop();

        delete pendingRequestIndexPlusOne[
            identityCommitment
        ];
    }

    function addMember(
        uint256 identityCommitment
    ) external onlyOwner {
        require(
            identityCommitment != 0,
            "Invalid identity commitment"
        );

        require(
            !memberExists[identityCommitment],
            "Member already exists"
        );

        semaphore.addMember(
            groupId,
            identityCommitment
        );

        members.push(identityCommitment);
        memberExists[identityCommitment] = true;

        emit MemberAdded(
            identityCommitment
        );
    }

    function addMembers(
        uint256[] calldata identityCommitments
    ) external onlyOwner {
        for (
            uint256 i = 0;
            i < identityCommitments.length;
            i++
        ) {
            uint256 commitment =
                identityCommitments[i];

            require(
                commitment != 0,
                "Invalid identity commitment"
            );

            require(
                !memberExists[commitment],
                "Member already exists"
            );

            semaphore.addMember(
                groupId,
                commitment
            );

            members.push(commitment);
            memberExists[commitment] = true;

            emit MemberAdded(
                commitment
            );
        }
    }

    function getMembers()
        external
        view
        returns (uint256[] memory)
    {
        return members;
    }

    function createPoll(
        string calldata question,
        string[] calldata options,
        uint256 startTime,
        uint256 endTime
    )
        external
        onlyOwner
        returns (uint256 pollId)
    {
        require(
            bytes(question).length > 0,
            "Question required"
        );

        require(
            options.length >= 2,
            "At least 2 options required"
        );

        require(
            endTime > startTime,
            "Invalid time range"
        );

        require(
            endTime > block.timestamp,
            "End time must be in the future"
        );

        for (
            uint256 i = 0;
            i < options.length;
            i++
        ) {
            require(
                bytes(options[i]).length > 0,
                "Empty option not allowed"
            );
        }

        pollId = nextPollId++;

        Poll storage poll = polls[pollId];

        poll.question = question;
        poll.startTime = startTime;
        poll.endTime = endTime;
        poll.closed = false;
        poll.exists = true;
        poll.totalVotes = 0;

        for (
            uint256 i = 0;
            i < options.length;
            i++
        ) {
            poll.options.push(options[i]);
        }

        pollIds.push(pollId);

        emit PollCreated(
            pollId,
            question,
            options.length,
            startTime,
            endTime
        );
    }

    function closePoll(
        uint256 pollId
    ) external onlyOwner {
        Poll storage poll = polls[pollId];

        require(
            poll.exists,
            "Poll does not exist"
        );

        require(
            !poll.closed,
            "Poll already closed"
        );

        poll.closed = true;

        emit PollClosed(
            pollId
        );
    }

    function vote(
        ISemaphore.SemaphoreProof calldata proof
    ) external {
        uint256 pollId = proof.scope;

        Poll storage poll = polls[pollId];

        require(
            poll.exists,
            "Poll does not exist"
        );

        require(
            !poll.closed,
            "Poll is closed"
        );

        require(
            block.timestamp >= poll.startTime,
            "Poll has not started"
        );

        require(
            block.timestamp <= poll.endTime,
            "Poll has ended"
        );

        require(
            proof.message < poll.options.length,
            "Invalid option"
        );

        semaphore.validateProof(
            groupId,
            proof
        );

        optionVotes[pollId][proof.message] += 1;
        poll.totalVotes += 1;

        emit VoteCast(
            pollId,
            proof.message
        );
    }

    function getPoll(
        uint256 pollId
    )
        external
        view
        returns (
            string memory question,
            uint256 startTime,
            uint256 endTime,
            bool closed,
            bool exists,
            uint256 totalVotes,
            uint256 optionCount
        )
    {
        Poll storage poll = polls[pollId];

        return (
            poll.question,
            poll.startTime,
            poll.endTime,
            poll.closed,
            poll.exists,
            poll.totalVotes,
            poll.options.length
        );
    }

    function getPollOptions(
        uint256 pollId
    )
        external
        view
        returns (string[] memory)
    {
        require(
            polls[pollId].exists,
            "Poll does not exist"
        );

        return polls[pollId].options;
    }

    function getOptionVotes(
        uint256 pollId,
        uint256 optionIndex
    )
        external
        view
        returns (uint256)
    {
        require(
            polls[pollId].exists,
            "Poll does not exist"
        );

        require(
            optionIndex < polls[pollId].options.length,
            "Invalid option"
        );

        return optionVotes[pollId][optionIndex];
    }

    function getResults(
        uint256 pollId
    )
        external
        view
        returns (uint256[] memory counts)
    {
        require(
            polls[pollId].exists,
            "Poll does not exist"
        );

        uint256 optionCount =
            polls[pollId].options.length;

        counts = new uint256[](optionCount);

        for (
            uint256 i = 0;
            i < optionCount;
            i++
        ) {
            counts[i] =
                optionVotes[pollId][i];
        }
    }

    function getPollIds()
        external
        view
        returns (uint256[] memory)
    {
        return pollIds;
    }

    function getPollCount()
        external
        view
        returns (uint256)
    {
        return pollIds.length;
    }

    function isPollActive(
        uint256 pollId
    )
        external
        view
        returns (bool)
    {
        Poll storage poll = polls[pollId];

        return (
            poll.exists &&
            !poll.closed &&
            block.timestamp >= poll.startTime &&
            block.timestamp <= poll.endTime
        );
    }
}