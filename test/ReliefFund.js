
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ReliefFund", function () {

    let reliefFund;
    let admin;
    let donor;
    let victim;
    let outsider;

    beforeEach(async function () {

        [admin, donor, victim, outsider] =
            await ethers.getSigners();

        const ReliefFund =
            await ethers.getContractFactory("ReliefFund");

        reliefFund = await ReliefFund.deploy();

        await reliefFund.waitForDeployment();
    });

    it("Should set deployer as admin", async function () {

        expect(await reliefFund.admin())
            .to.equal(admin.address);

    });

    it("Should accept donations", async function () {

        await reliefFund.connect(donor).donate({
            value: ethers.parseEther("5")
        });

        expect(await reliefFund.totalDonated())
            .to.equal(ethers.parseEther("5"));

    });

    it("Should allow admin to verify victims", async function () {

        await reliefFund.connect(donor).donate({
            value: ethers.parseEther("5")
        });

        await reliefFund.addVictim(
            victim.address,
            ethers.parseEther("2")
        );

        expect(await reliefFund.verifiedVictims(victim.address))
            .to.equal(true);

    });

    it("Should prevent non-admin verification", async function () {

        await expect(
            reliefFund.connect(outsider).addVictim(
                victim.address,
                ethers.parseEther("1")
            )
        ).to.be.revertedWith(
            "Only admin can perform this action"
        );

    });

    it("Should prevent unverified victims from claiming", async function () {

        await expect(
            reliefFund.connect(victim).claimFunds()
        ).to.be.revertedWith(
            "You are not a verified victim"
        );

    });

    it("Should allow verified victims to claim funds", async function () {

        await reliefFund.connect(donor).donate({
            value: ethers.parseEther("5")
        });

        await reliefFund.addVictim(
            victim.address,
            ethers.parseEther("2")
        );

        await expect(
            reliefFund.connect(victim).claimFunds()
        ).to.emit(reliefFund, "FundsClaimed")
         .withArgs(
            victim.address,
            ethers.parseEther("2")
         );

        expect(await reliefFund.hasClaimed(victim.address))
            .to.equal(true);

    });

    it("Should prevent double claiming", async function () {

        await reliefFund.connect(donor).donate({
            value: ethers.parseEther("5")
        });

        await reliefFund.addVictim(
            victim.address,
            ethers.parseEther("2")
        );

        await reliefFund.connect(victim).claimFunds();

        await expect(
            reliefFund.connect(victim).claimFunds()
        ).to.be.revertedWith(
            "Funds already claimed"
        );

    });

    it("Should prevent allocation beyond available funds", async function () {

        await reliefFund.connect(donor).donate({
            value: ethers.parseEther("2")
        });

        await expect(
            reliefFund.addVictim(
                victim.address,
                ethers.parseEther("3")
            )
        ).to.be.revertedWith(
            "Insufficient available funds"
        );

    });

});
