
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title ReliefFund
 * @notice Transparent relief fund with two layers:
 *  1. A general relief pool (donate / addVictim / claimFunds) - original API, unchanged.
 *  2. Earmarked relief campaigns. Money donated to a campaign can only be
 *     allocated to beneficiaries of that same campaign.
 *
 * Accounting invariant (always holds):
 *   balance == generalAvailable
 *            + campaignUnallocated
 *            + (totalAllocated - totalClaimed)
 */
contract ReliefFund {

    address public admin;

    uint256 public totalDonated;    // general + campaign donations
    uint256 public totalAllocated;  // general + campaign allocations
    uint256 public totalClaimed;    // general + campaign claims

    mapping(address => bool) public verifiedVictims;
    mapping(address => uint256) public allocations;
    mapping(address => bool) public hasClaimed;

    // ---------------------------------------------------------------
    // Campaigns
    // ---------------------------------------------------------------

    struct Campaign {
        uint256 id;
        string title;
        string description;
        string category;
        string location;
        uint256 goal;
        uint256 raised;
        uint256 allocated;
        uint256 claimed;
        uint256 deadline;
        uint256 createdAt;
        uint256 donorCount;
        uint256 beneficiaryCount;
        bool active;
    }

    Campaign[] internal campaigns;

    // Campaign funds that have been raised but not yet allocated to anyone
    uint256 public campaignUnallocated;
    // Donations that went to the general pool only
    uint256 public generalDonated;

    mapping(uint256 => mapping(address => uint256)) public campaignContributions;
    mapping(uint256 => mapping(address => uint256)) public campaignAllocations;
    mapping(uint256 => mapping(address => bool)) public campaignClaimed;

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

    event CampaignCreated(
        uint256 indexed campaignId,
        string title,
        uint256 goal,
        uint256 deadline
    );

    event CampaignStatusChanged(
        uint256 indexed campaignId,
        bool active
    );

    event CampaignDonationReceived(
        uint256 indexed campaignId,
        address indexed donor,
        uint256 amount
    );

    event CampaignBeneficiaryAdded(
        uint256 indexed campaignId,
        address indexed beneficiary,
        uint256 amount
    );

    event CampaignFundsClaimed(
        uint256 indexed campaignId,
        address indexed beneficiary,
        uint256 amount
    );

    event AdminTransferred(
        address indexed previousAdmin,
        address indexed newAdmin
    );

    modifier onlyAdmin() {
        require(
            msg.sender == admin,
            "Only admin can perform this action"
        );
        _;
    }

    modifier campaignExists(uint256 _id) {
        require(_id < campaigns.length, "Campaign does not exist");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    // Plain ETH transfers are treated as general-pool donations
    receive() external payable {
        donate();
    }

    // ---------------------------------------------------------------
    // General relief pool (original API)
    // ---------------------------------------------------------------

    // Anyone can donate ETH
    function donate() public payable {
        require(
            msg.value > 0,
            "Donation must be greater than zero"
        );

        totalDonated += msg.value;
        generalDonated += msg.value;

        emit DonationReceived(msg.sender, msg.value);
    }

    // Admin verifies victims and allocates relief funds from the general pool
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

        require(
            _amount <= getAvailableFunds(),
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

    // ---------------------------------------------------------------
    // Campaigns
    // ---------------------------------------------------------------

    function createCampaign(
        string calldata _title,
        string calldata _description,
        string calldata _category,
        string calldata _location,
        uint256 _goal,
        uint256 _deadline
    ) external onlyAdmin returns (uint256) {

        require(bytes(_title).length > 0, "Title is required");
        require(bytes(_title).length <= 120, "Title too long");
        require(bytes(_description).length <= 2000, "Description too long");
        require(_goal > 0, "Goal must be greater than zero");
        require(_deadline > block.timestamp, "Deadline must be in the future");

        uint256 id = campaigns.length;

        campaigns.push(Campaign({
            id: id,
            title: _title,
            description: _description,
            category: _category,
            location: _location,
            goal: _goal,
            raised: 0,
            allocated: 0,
            claimed: 0,
            deadline: _deadline,
            createdAt: block.timestamp,
            donorCount: 0,
            beneficiaryCount: 0,
            active: true
        }));

        emit CampaignCreated(id, _title, _goal, _deadline);

        return id;
    }

    function setCampaignActive(
        uint256 _id,
        bool _active
    ) external onlyAdmin campaignExists(_id) {

        require(
            campaigns[_id].active != _active,
            "Status unchanged"
        );

        campaigns[_id].active = _active;

        emit CampaignStatusChanged(_id, _active);
    }

    function donateToCampaign(
        uint256 _id
    ) external payable campaignExists(_id) {

        Campaign storage c = campaigns[_id];

        require(msg.value > 0, "Donation must be greater than zero");
        require(c.active, "Campaign is not accepting donations");
        require(block.timestamp <= c.deadline, "Campaign has ended");

        if (campaignContributions[_id][msg.sender] == 0) {
            c.donorCount += 1;
        }

        campaignContributions[_id][msg.sender] += msg.value;
        c.raised += msg.value;

        totalDonated += msg.value;
        campaignUnallocated += msg.value;

        emit CampaignDonationReceived(_id, msg.sender, msg.value);
    }

    function allocateFromCampaign(
        uint256 _id,
        address _beneficiary,
        uint256 _amount
    ) external onlyAdmin campaignExists(_id) {

        Campaign storage c = campaigns[_id];

        require(_beneficiary != address(0), "Invalid beneficiary address");
        require(_amount > 0, "Allocation must be greater than zero");
        require(
            campaignAllocations[_id][_beneficiary] == 0,
            "Beneficiary already allocated"
        );
        require(
            _amount <= c.raised - c.allocated,
            "Insufficient campaign funds"
        );

        campaignAllocations[_id][_beneficiary] = _amount;
        c.allocated += _amount;
        c.beneficiaryCount += 1;

        campaignUnallocated -= _amount;
        totalAllocated += _amount;

        emit CampaignBeneficiaryAdded(_id, _beneficiary, _amount);
    }

    function claimCampaignFunds(
        uint256 _id
    ) external campaignExists(_id) {

        uint256 amount = campaignAllocations[_id][msg.sender];

        require(amount > 0, "No allocation for this campaign");
        require(!campaignClaimed[_id][msg.sender], "Funds already claimed");

        campaignClaimed[_id][msg.sender] = true;
        campaigns[_id].claimed += amount;
        totalClaimed += amount;

        (bool success, ) =
            payable(msg.sender).call{value: amount}("");

        require(success, "Transfer failed");

        emit CampaignFundsClaimed(_id, msg.sender, amount);
    }

    function campaignCount() external view returns (uint256) {
        return campaigns.length;
    }

    function getCampaign(
        uint256 _id
    ) external view campaignExists(_id) returns (Campaign memory) {
        return campaigns[_id];
    }

    function getCampaigns() external view returns (Campaign[] memory) {
        return campaigns;
    }

    // ---------------------------------------------------------------
    // Governance
    // ---------------------------------------------------------------

    function transferAdmin(address _newAdmin) external onlyAdmin {
        require(_newAdmin != address(0), "Invalid admin address");
        emit AdminTransferred(admin, _newAdmin);
        admin = _newAdmin;
    }

    // ---------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------

    // Returns total contract balance
    function getContractBalance()
        public
        view
        returns (uint256)
    {
        return address(this).balance;
    }

    // Returns general-pool funds that are not allocated and not earmarked
    // for a campaign
    function getAvailableFunds()
        public
        view
        returns (uint256)
    {
        return address(this).balance -
            (totalAllocated - totalClaimed) -
            campaignUnallocated;
    }
}
