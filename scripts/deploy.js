
const { ethers } = require("hardhat");

async function main() {

    const [deployer] = await ethers.getSigners();

    console.log("Deploying ReliefFund...");
    console.log("Admin address:", deployer.address);

    const ReliefFund =
        await ethers.getContractFactory("ReliefFund");

    const reliefFund = await ReliefFund.deploy();

    await reliefFund.waitForDeployment();

    const address = await reliefFund.getAddress();

    console.log("ReliefFund deployed successfully!");
    console.log("Contract Address:", address);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
