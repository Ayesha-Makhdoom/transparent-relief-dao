const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ReliefFund campaigns", function () {

    let fund, admin, donor, donor2, beneficiary, outsider;
    const ONE_DAY = 24 * 60 * 60;

    async function future(seconds = 30 * ONE_DAY) {
        const block = await ethers.provider.getBlock("latest");
        return block.timestamp + seconds;
    }

    async function createDefault() {
        await fund.createCampaign(
            "Flood shelters",
            "Temporary shelters for displaced families",
            "Shelter",
            "Sindh",
            ethers.parseEther("10"),
            await future()
        );
    }

    beforeEach(async function () {
        [admin, donor, donor2, beneficiary, outsider] = await ethers.getSigners();
        const F = await ethers.getContractFactory("ReliefFund");
        fund = await F.deploy();
        await fund.waitForDeployment();
    });

    it("lets the admin create a campaign and emits CampaignCreated", async function () {
        const deadline = await future();
        await expect(fund.createCampaign("A", "d", "Food", "X", ethers.parseEther("1"), deadline))
            .to.emit(fund, "CampaignCreated")
            .withArgs(0, "A", ethers.parseEther("1"), deadline);
        expect(await fund.campaignCount()).to.equal(1);
        const c = await fund.getCampaign(0);
        expect(c.title).to.equal("A");
        expect(c.active).to.equal(true);
    });

    it("rejects campaign creation by non-admin", async function () {
        await expect(
            fund.connect(outsider).createCampaign("A", "d", "Food", "X", 1, await future())
        ).to.be.revertedWith("Only admin can perform this action");
    });

    it("validates campaign inputs", async function () {
        await expect(fund.createCampaign("", "d", "c", "l", 1, await future()))
            .to.be.revertedWith("Title is required");
        await expect(fund.createCampaign("A", "d", "c", "l", 0, await future()))
            .to.be.revertedWith("Goal must be greater than zero");
        const block = await ethers.provider.getBlock("latest");
        await expect(fund.createCampaign("A", "d", "c", "l", 1, block.timestamp))
            .to.be.revertedWith("Deadline must be in the future");
    });

    it("tracks campaign donations, unique donors and totals", async function () {
        await createDefault();
        await expect(fund.connect(donor).donateToCampaign(0, { value: ethers.parseEther("2") }))
            .to.emit(fund, "CampaignDonationReceived")
            .withArgs(0, donor.address, ethers.parseEther("2"));
        await fund.connect(donor).donateToCampaign(0, { value: ethers.parseEther("1") });
        await fund.connect(donor2).donateToCampaign(0, { value: ethers.parseEther("1") });

        const c = await fund.getCampaign(0);
        expect(c.raised).to.equal(ethers.parseEther("4"));
        expect(c.donorCount).to.equal(2);
        expect(await fund.totalDonated()).to.equal(ethers.parseEther("4"));
        expect(await fund.campaignUnallocated()).to.equal(ethers.parseEther("4"));
        expect(await fund.campaignContributions(0, donor.address)).to.equal(ethers.parseEther("3"));
    });

    it("rejects zero, closed, expired and unknown campaign donations", async function () {
        await createDefault();
        await expect(fund.connect(donor).donateToCampaign(0, { value: 0 }))
            .to.be.revertedWith("Donation must be greater than zero");
        await expect(fund.connect(donor).donateToCampaign(5, { value: 1 }))
            .to.be.revertedWith("Campaign does not exist");

        await fund.setCampaignActive(0, false);
        await expect(fund.connect(donor).donateToCampaign(0, { value: 1 }))
            .to.be.revertedWith("Campaign is not accepting donations");
        await expect(fund.setCampaignActive(0, false))
            .to.be.revertedWith("Status unchanged");
        await fund.setCampaignActive(0, true);

        await ethers.provider.send("evm_increaseTime", [31 * ONE_DAY]);
        await ethers.provider.send("evm_mine", []);
        await expect(fund.connect(donor).donateToCampaign(0, { value: 1 }))
            .to.be.revertedWith("Campaign has ended");
    });

    it("keeps campaign money out of the general pool", async function () {
        await createDefault();
        await fund.connect(donor).donateToCampaign(0, { value: ethers.parseEther("5") });
        await fund.connect(donor).donate({ value: ethers.parseEther("1") });

        expect(await fund.getAvailableFunds()).to.equal(ethers.parseEther("1"));
        await expect(fund.addVictim(beneficiary.address, ethers.parseEther("2")))
            .to.be.revertedWith("Insufficient available funds");
    });

    it("allocates from a campaign and lets the beneficiary claim once", async function () {
        await createDefault();
        await fund.connect(donor).donateToCampaign(0, { value: ethers.parseEther("3") });

        await expect(fund.allocateFromCampaign(0, beneficiary.address, ethers.parseEther("2")))
            .to.emit(fund, "CampaignBeneficiaryAdded")
            .withArgs(0, beneficiary.address, ethers.parseEther("2"));

        await expect(fund.allocateFromCampaign(0, outsider.address, ethers.parseEther("2")))
            .to.be.revertedWith("Insufficient campaign funds");
        await expect(fund.allocateFromCampaign(0, beneficiary.address, 1))
            .to.be.revertedWith("Beneficiary already allocated");

        await expect(fund.connect(beneficiary).claimCampaignFunds(0))
            .to.changeEtherBalances(
                [beneficiary, fund],
                [ethers.parseEther("2"), ethers.parseEther("-2")]
            );
        await expect(fund.connect(beneficiary).claimCampaignFunds(0))
            .to.be.revertedWith("Funds already claimed");
        await expect(fund.connect(outsider).claimCampaignFunds(0))
            .to.be.revertedWith("No allocation for this campaign");

        const c = await fund.getCampaign(0);
        expect(c.claimed).to.equal(ethers.parseEther("2"));
        expect(c.beneficiaryCount).to.equal(1);
        expect(await fund.totalClaimed()).to.equal(ethers.parseEther("2"));
    });

    it("blocks non-admin campaign management", async function () {
        await createDefault();
        await fund.connect(donor).donateToCampaign(0, { value: ethers.parseEther("1") });
        await expect(fund.connect(outsider).setCampaignActive(0, false))
            .to.be.revertedWith("Only admin can perform this action");
        await expect(fund.connect(outsider).allocateFromCampaign(0, outsider.address, 1))
            .to.be.revertedWith("Only admin can perform this action");
        await expect(fund.connect(outsider).transferAdmin(outsider.address))
            .to.be.revertedWith("Only admin can perform this action");
    });

    it("treats plain ETH transfers as general donations", async function () {
        await expect(donor.sendTransaction({ to: await fund.getAddress(), value: ethers.parseEther("1") }))
            .to.emit(fund, "DonationReceived")
            .withArgs(donor.address, ethers.parseEther("1"));
        expect(await fund.generalDonated()).to.equal(ethers.parseEther("1"));
    });

    it("transfers admin rights", async function () {
        await expect(fund.transferAdmin(donor.address))
            .to.emit(fund, "AdminTransferred")
            .withArgs(admin.address, donor.address);
        expect(await fund.admin()).to.equal(donor.address);
        await expect(fund.createCampaign("A", "d", "c", "l", 1, await future()))
            .to.be.revertedWith("Only admin can perform this action");
    });

    it("keeps the balance invariant after mixed activity", async function () {
        await createDefault();
        await fund.connect(donor).donate({ value: ethers.parseEther("4") });
        await fund.connect(donor2).donateToCampaign(0, { value: ethers.parseEther("3") });
        await fund.addVictim(outsider.address, ethers.parseEther("1"));
        await fund.allocateFromCampaign(0, beneficiary.address, ethers.parseEther("2"));
        await fund.connect(outsider).claimFunds();

        const balance = await fund.getContractBalance();
        const available = await fund.getAvailableFunds();
        const unalloc = await fund.campaignUnallocated();
        const outstanding = (await fund.totalAllocated()) - (await fund.totalClaimed());
        expect(balance).to.equal(available + unalloc + outstanding);
        expect(available).to.equal(ethers.parseEther("3"));
    });
});
