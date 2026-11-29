
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract ReliefFund {

    address public admin;

    uint256 public totalDonated;
    uint256 public totalAllocated;
    uint256 public totalClaimed;

    mapping(address => bool) public verifiedVictims;
    mapping(address => uint256) public allocations;
    mapping(address => bool) public hasClaimed;

    event DonationReceived(
        address indexed donor,
        uint256 amount
    );

    event VictimVerified(
        address indexed victim,
        uint256 allocation
    );

    event FundsClaimed(
        address indexed victim,
        uint256 amount
    );

    modifier onlyAdmin() {
        require(
            msg.sender == admin,
            "Only admin can perform this action"
        );
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    // Anyone can donate ETH
    function donate() public payable {
        require(
            msg.value > 0,
            "Donation must be greater than zero"
        );

        totalDonated += msg.value;

        emit DonationReceived(msg.sender, msg.value);
    }

    // Admin verifies victims and allocates relief funds
    function addVictim(
        address _victim,
        uint256 _amount
    ) public onlyAdmin {

        require(
            _victim != address(0),
            "Invalid victim address"
        );

        require(
            !verifiedVictims[_victim],
            "Victim already verified"
        );

        require(
            _amount > 0,
            "Allocation must be greater than zero"
        );

        uint256 unclaimedAllocations =
            totalAllocated - totalClaimed;

        uint256 availableFunds =
            address(this).balance - unclaimedAllocations;

        require(
            _amount <= availableFunds,
            "Insufficient available funds"
        );

        verifiedVictims[_victim] = true;
        allocations[_victim] = _amount;

        totalAllocated += _amount;

        emit VictimVerified(_victim, _amount);
    }

    // Verified victims claim their allocated funds
    function claimFunds() public {

        require(
            verifiedVictims[msg.sender],
            "You are not a verified victim"
        );

        require(
            !hasClaimed[msg.sender],
            "Funds already claimed"
        );

        uint256 amount = allocations[msg.sender];

        require(
            amount > 0,
            "No funds allocated"
        );

        hasClaimed[msg.sender] = true;
        totalClaimed += amount;

        (bool success, ) =
            payable(msg.sender).call{value: amount}("");

        require(
            success,
            "Transfer failed"
        );

        emit FundsClaimed(msg.sender, amount);
    }

    // Returns total contract balance
    function getContractBalance()
        public
        view
        returns (uint256)
    {
        return address(this).balance;
    }

    // Returns unallocated funds
    function getAvailableFunds()
        public
        view
        returns (uint256)
    {
        return address(this).balance -
            (totalAllocated - totalClaimed);
    }
}
